import threading
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import Mock

import pytest
from fastapi import HTTPException
from sqlalchemy import select

from app import models
from app.config import settings
from app.database import SessionLocal
from app.routers import career_chat, guidance, model_compare

from .test_career_chat import _with_portfolio


def _events():
    with SessionLocal() as db:
        return [(row.kind, row.status) for row in db.scalars(select(models.AIUsageEvent).order_by(models.AIUsageEvent.id))]


def test_comparison_reserves_two_units_before_either_call(client, auth, monkeypatch):
    _with_portfolio(client, auth)
    monkeypatch.setattr(settings, 'ai_chat_messages_per_hour', 1)
    provider = Mock(return_value=model_compare.CompareResponse(recommendations=[]))
    monkeypatch.setattr(model_compare, '_call_provider', provider)
    response = client.post('/career/compare', headers=auth, json={'question': 'Which courses fit?'})
    assert response.status_code == 429
    provider.assert_not_called()
    assert _events() == []


def test_partial_comparison_failure_counts_both_attempts_and_blocks_chat(client, auth, monkeypatch):
    _with_portfolio(client, auth)
    monkeypatch.setattr(settings, 'ai_chat_messages_per_hour', 2)
    provider = Mock(side_effect=[model_compare.CompareResponse(recommendations=[]), HTTPException(503, 'Provider failed')])
    monkeypatch.setattr(model_compare, '_call_provider', provider)
    response = client.post('/career/compare', headers=auth, json={'question': 'Which courses fit?'})
    assert response.status_code == 200
    assert [item['status'] for item in response.json()['models']] == ['ok', 'error']
    assert _events() == [('chat', 'completed'), ('chat', 'failed')]
    chat = Mock()
    monkeypatch.setattr(career_chat, 'generate_answer', chat)
    assert client.post('/career/chat', headers=auth, json={'message': 'Hello'}).status_code == 429
    chat.assert_not_called()


def test_legacy_guidance_shares_hourly_and_daily_budgets(client, auth, monkeypatch):
    _with_portfolio(client, auth)
    monkeypatch.setattr(settings, 'ai_chat_messages_per_hour', 0)
    provider = Mock()
    monkeypatch.setattr(guidance.ai, 'generate_guidance', provider)
    assert client.post('/guidance', headers=auth).status_code == 429
    provider.assert_not_called()
    monkeypatch.setattr(settings, 'ai_chat_messages_per_hour', 30)
    monkeypatch.setattr(settings, 'ai_roadmap_generations_per_day', 0)
    assert client.post('/guidance', headers=auth).status_code == 429
    provider.assert_not_called()
    assert _events() == []


def test_concurrent_requests_cannot_oversubscribe_inflight_capacity(client, auth, monkeypatch):
    monkeypatch.setattr(settings, 'ai_chat_messages_per_hour', 1)
    started, release = threading.Event(), threading.Event()
    calls = []

    def generate(*args, **kwargs):
        calls.append(1)
        started.set()
        assert release.wait(10)
        return career_chat._answer('Synthetic answer'), 'mock'

    monkeypatch.setattr(career_chat, 'generate_answer', generate)
    with ThreadPoolExecutor(max_workers=2) as pool:
        first = pool.submit(client.post, '/career/chat', headers=auth, json={'message': 'Hello'})
        assert started.wait(10)
        try:
            second = client.post('/career/chat', headers=auth, json={'message': 'Concurrent hello'})
            assert second.status_code == 429
            assert _events() == [('chat', 'reserved')]
        finally:
            release.set()
        assert first.result(timeout=10).status_code == 200
    assert calls == [1]
    assert _events() == [('chat', 'completed')]


def test_guidance_success_consumes_daily_budget_but_preserves_ordinary_chat(client, auth, monkeypatch):
    _with_portfolio(client, auth)
    monkeypatch.setattr(settings, 'ai_roadmap_generations_per_day', 1)
    assert client.post('/guidance', headers=auth).status_code == 201
    assert _events() == [('guidance', 'completed')]
    assert client.post('/career/chat', headers=auth, json={'message': 'Generate a new roadmap'}).status_code == 429
    assert client.post('/career/chat', headers=auth, json={'message': 'Hello'}).status_code == 200


def test_unconfigured_provider_is_not_recorded_as_actual_usage(client, auth, monkeypatch):
    _with_portfolio(client, auth)
    monkeypatch.setattr(settings, 'openai_api_key', '')
    monkeypatch.setattr(settings, 'anthropic_api_key', '')
    monkeypatch.setattr(model_compare, 'compare_pair', lambda: [('openai', 'first'), ('anthropic', 'second')])
    assert client.post('/career/compare', headers=auth, json={'question': 'Which courses fit?'}).status_code == 200
    assert _events() == [('chat', 'not_attempted'), ('chat', 'not_attempted')]
    monkeypatch.setattr(settings, 'ai_chat_messages_per_hour', 1)
    assert client.post('/career/chat', headers=auth, json={'message': 'Hello'}).status_code == 200


def test_mock_provider_responses_do_not_consume_provider_quota(client, auth, monkeypatch):
    """The offline assistant never calls a provider, so its chat and roadmap
    rejections are recorded as not_attempted and must not exhaust the
    provider-call budgets (previously a handful of mock roadmap rejections
    burned the whole daily roadmap allowance)."""
    _with_portfolio(client, auth)
    monkeypatch.setattr(settings, 'ai_provider', 'mock')
    monkeypatch.setattr(settings, 'ai_chat_messages_per_hour', 1)
    monkeypatch.setattr(settings, 'ai_roadmap_generations_per_day', 1)
    assert client.post('/career/chat', headers=auth, json={'message': 'Hello'}).status_code == 200
    assert client.post('/career/chat', headers=auth, json={'message': 'Hello again'}).status_code == 200
    auto = client.post('/career/roadmap/auto', headers=auth)
    assert auto.status_code == 200, auto.text
    assert auto.json()['status'] == 'unverified'
    # A real provider call here would still be limited to 1/day.
    second = client.post('/career/chat', headers=auth, json={'message': 'Generate a new roadmap'})
    assert second.status_code == 200
    assert _events() == [
        ('chat', 'not_attempted'), ('chat', 'not_attempted'),
        ('auto_roadmap', 'not_attempted'), ('chat_roadmap', 'not_attempted'),
    ]


@pytest.mark.parametrize('unavailable,code', [(True, 503), (False, 502)])
def test_failed_guidance_attempt_is_counted_once_before_retry(client, auth, monkeypatch, unavailable, code):
    _with_portfolio(client, auth)
    monkeypatch.setattr(settings, 'ai_chat_messages_per_hour', 1)
    provider = Mock(side_effect=guidance.ai.AIServiceError('Synthetic provider failure', unavailable=unavailable))
    monkeypatch.setattr(guidance.ai, 'generate_guidance', provider)
    assert client.post('/guidance', headers=auth).status_code == code
    assert _events() == [('guidance', 'failed')]
    assert client.post('/guidance', headers=auth).status_code == 429
    assert provider.call_count == 1


@pytest.mark.parametrize('path,body,code', [
    ('/guidance', None, 400), ('/career/compare', {'question': 'Which courses?'}, 409),
    ('/career/roadmap/auto', None, 409), ('/career/chat', {'message': ''}, 422),
])
def test_validation_and_readiness_rejections_create_no_usage(client, auth, monkeypatch, path, body, code):
    generate, legacy, compare = Mock(), Mock(), Mock()
    monkeypatch.setattr(career_chat, 'generate_answer', generate)
    monkeypatch.setattr(guidance.ai, 'generate_guidance', legacy)
    monkeypatch.setattr(model_compare, '_call_provider', compare)
    assert client.post(path, headers=auth, json=body).status_code == code
    assert _events() == []
    for provider in (generate, legacy, compare):
        provider.assert_not_called()


def test_simultaneous_reservations_serialize_at_database_boundary(client, auth, monkeypatch):
    monkeypatch.setattr(settings, 'ai_chat_messages_per_hour', 2)
    barrier = threading.Barrier(6)
    reserve = career_chat.reserve_usage
    calls = []

    def simultaneous(*args):
        barrier.wait(timeout=10)
        return reserve(*args)

    def generate(*args, **kwargs):
        calls.append(1)
        return career_chat._answer('Synthetic reply'), 'mock'

    monkeypatch.setattr(career_chat, 'reserve_usage', simultaneous)
    monkeypatch.setattr(career_chat, 'generate_answer', generate)
    with ThreadPoolExecutor(max_workers=6) as pool:
        responses = list(pool.map(lambda _: client.post('/career/chat', headers=auth, json={'message': 'Hello'}), range(6)))
    assert sorted(r.status_code for r in responses) == [200, 200, 429, 429, 429, 429]
    assert len(calls) == 2
    assert _events() == [('chat', 'completed'), ('chat', 'completed')]
