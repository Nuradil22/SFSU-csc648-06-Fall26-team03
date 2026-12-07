import { useCallback, useEffect, useRef, useState } from "react";
import MessageList from "./MessageList";
import ChatInput from "./ChatInput";
import PortfolioReadinessNotice from "./PortfolioReadinessNotice";
import { sendMessage } from "../../services/chatService";
import {
    compareCareerModels,
    decideRoadmapProposal,
    generateAutoRoadmap,
    getCareerChatHistory,
    getCareerReadiness,
    getRoadmapProposals,
    getToken
} from "../../lib/api";
import "./Chat.css";

const LOGIN_MESSAGE = "Please log in to chat with your career assistant.";

// Sent when the student asks for an updated roadmap after portfolio changes.
const UPDATE_ROADMAP_MESSAGE =
    "Please generate an updated roadmap based on my latest portfolio.";

function proposalMessage(id, proposal) {
    return {
        id: `proposal-${id}`,
        role: "proposal",
        proposalId: id,
        proposal,
        status: "pending",
        busy: false,
        error: null
    };
}

// Career assistant backed by POST /career/chat (OpenAI, personalized from the
// user's portfolio). Roadmaps the AI generates arrive as pending proposals;
// nothing becomes the official roadmap until the user approves it.
//
// Once the portfolio is ready, POST /career/roadmap/auto runs once per page
// load; the backend decides whether a first draft is needed (it never
// regenerates on refresh or replaces an approved roadmap).
//
// onRoadmapApproved is called after a proposal is approved so the host page
// can reload the official roadmap.
export default function ChatWindow({ onRoadmapApproved }) {
    const [messages, setMessages] = useState([
        {
            id: "welcome",
            role: "assistant",
            content:
                "Hi! I'm your career guide. Ask me about career paths, university courses, certifications, or ways to improve your portfolio. Ask for a roadmap and I'll draft one for you to approve."
        }
    ]);

    const [isLoading, setIsLoading] = useState(false);

    // Automatic roadmap generation (P1).
    const autoStarted = useRef(false);
    const [isGenerating, setIsGenerating] = useState(false);
    const [isComparing, setIsComparing] = useState(false);
    const [portfolioChanged, setPortfolioChanged] = useState(false);

    // {ready, missing, optional_missing} from GET /career/readiness; null
    // until loaded (or if it fails; the backend still enforces the check).
    // "ready" only gates roadmaps: the chat itself is always available.
    const [readiness, setReadiness] = useState(null);
    const roadmapBlocked = Boolean(readiness && !readiness.ready);

    const refreshReadiness = useCallback(() => {
        if (!getToken()) return;

        getCareerReadiness()
            .then(setReadiness)
            .catch((error) => console.error("Portfolio readiness error:", error));
    }, []);

    // Check on open, and again whenever the student returns to this tab
    // (e.g. after saving portfolio details in another tab).
    useEffect(() => {
        refreshReadiness();
        window.addEventListener("focus", refreshReadiness);
        return () => window.removeEventListener("focus", refreshReadiness);
    }, [refreshReadiness]);

    function addMessage(role, content, resources = [], id = crypto.randomUUID()) {
        setMessages((previous) =>
            previous.some((m) => m.id === id)
                ? previous
                : [...previous, { id, role, content, resources }]
        );
    }

    // The backend marks older pending drafts as replaced when it stores a new one.
    function supersedePendingProposals() {
        setMessages((previous) =>
            previous.map((m) =>
                m.role === "proposal" && m.status === "pending"
                    ? { ...m, status: "superseded" }
                    : m
            )
        );
    }

    // Adds proposals, skipping any already shown (avoids duplicates when the
    // initial load and a new chat reply overlap).
    function addProposals(items) {
        setMessages((previous) => {
            const shown = new Set(previous.map((m) => m.id));
            const fresh = items.filter((m) => !shown.has(m.id));
            return fresh.length ? [...previous, ...fresh] : previous;
        });
    }

    function patchMessage(id, fields) {
        setMessages((previous) =>
            previous.map((m) => (m.id === id ? { ...m, ...fields } : m))
        );
    }

    // On open: restore the saved conversation (the same history the AI sees),
    // then show any proposals still awaiting the user's review.
    useEffect(() => {
        if (!getToken()) return;

        let active = true;

        Promise.allSettled([getCareerChatHistory(), getRoadmapProposals()])
            .then(([history, proposals]) => {
                if (!active) return;

                if (history.status === "fulfilled") {
                    const past = history.value.map((m) => ({
                        id: `history-${m.id}`,
                        role: m.role,
                        content: m.content,
                        resources: m.resources || []
                    }));

                    // Keep the welcome first and anything sent since opening last.
                    setMessages((previous) => {
                        const [welcome, ...rest] = previous;
                        const shown = new Set(rest.map((m) => m.id));
                        return [welcome, ...past.filter((m) => !shown.has(m.id)), ...rest];
                    });
                } else {
                    console.error("Chat history error:", history.reason);
                }

                if (proposals.status === "fulfilled") {
                    // API returns newest first; show oldest first like a conversation.
                    addProposals(
                        [...proposals.value].reverse().map((p) => proposalMessage(p.id, p))
                    );
                } else {
                    console.error("Roadmap proposals error:", proposals.reason);
                }
            });

        return () => {
            active = false;
        };
    }, []);

    // Once the portfolio is known to be ready: ask the backend for a first
    // roadmap draft. The ref keeps it to one request per page load (React's
    // development double-invoke included); the backend prevents duplicates
    // across refreshes.
    useEffect(() => {
        if (!readiness?.ready || autoStarted.current || !getToken()) return;
        autoStarted.current = true;

        setIsGenerating(true);

        generateAutoRoadmap()
            .then((result) => {
                if (result.status === "generated") {
                    addMessage(
                        "assistant",
                        result.reply,
                        result.resources || [],
                        `history-${result.message_id}`
                    );
                    addProposals([proposalMessage(result.proposal_id, result.proposal)]);
                } else if (result.status === "unverified") {
                    // Research found no verified course, program, or
                    // certificate: no draft, just the explanation.
                    addMessage(
                        "assistant",
                        result.reply,
                        result.resources || [],
                        `history-${result.message_id}`
                    );
                } else if (result.status === "pending") {
                    addProposals([proposalMessage(result.proposal_id, result.proposal)]);
                } else if (result.status === "approved") {
                    setPortfolioChanged(Boolean(result.portfolio_changed));
                }
            })
            .catch((error) => {
                console.error("Automatic roadmap error:", error);

                if (error.status === 409) {
                    refreshReadiness();
                } else if (error.status !== 401) {
                    addMessage(
                        "error",
                        `I couldn't prepare your roadmap automatically: ${error.message} You can still ask me for one.`
                    );
                }
            })
            .finally(() => setIsGenerating(false));
    }, [readiness, refreshReadiness]);

    async function handleSend(content) {
        if (!content.trim() || isLoading || isGenerating) return;

        addMessage("user", content);

        if (!getToken()) {
            addMessage("error", LOGIN_MESSAGE);
            return;
        }

        setIsLoading(true);

        try {
            const response = await sendMessage(content);

            addMessage(
                "assistant",
                response?.reply || "I couldn't generate a response.",
                response?.resources || []
            );

            // A roadmap generated by the AI and validated + stored by the
            // backend as a pending proposal (older drafts are replaced).
            if (response?.proposal_id && response.proposal) {
                supersedePendingProposals();
                addProposals([
                    proposalMessage(response.proposal_id, response.proposal)
                ]);
                setPortfolioChanged(false);
            }
        } catch (error) {
            console.error("Career assistant error:", error);

            if (error.status === 409) {
                // A roadmap was requested before the required portfolio
                // details were saved: the backend says exactly what is
                // missing; the notice links to where to add it.
                addMessage("error", error.message);
                refreshReadiness();
            } else {
                addMessage(
                    "error",
                    error.status === 401 ? LOGIN_MESSAGE : error.message
                );
            }
        } finally {
            setIsLoading(false);
        }
    }

    async function handleCompare(content) {
        if (!content.trim() || isLoading || isGenerating || isComparing) return;

        addMessage("user", content);

        if (!getToken()) {
            addMessage("error", LOGIN_MESSAGE);
            return;
        }

        setIsComparing(true);

        try {
            const result = await compareCareerModels(content);
            setMessages((previous) => [
                ...previous,
                { id: crypto.randomUUID(), role: "comparison", comparison: result }
            ]);
        } catch (error) {
            console.error("Model comparison error:", error);

            if (error.status === 409) {
                refreshReadiness();
            } else {
                addMessage(
                    "error",
                    error.status === 401 ? LOGIN_MESSAGE : error.message
                );
            }
        } finally {
            setIsComparing(false);
        }
    }

    async function handleDecide(message, decision) {
        patchMessage(message.id, { busy: true, error: null });

        try {
            const result = await decideRoadmapProposal(message.proposalId, decision);
            patchMessage(message.id, { busy: false, status: result.status });

            if (result.status === "approved") {
                onRoadmapApproved?.();
            }
        } catch (error) {
            console.error("Roadmap decision error:", error);
            patchMessage(message.id, {
                busy: false,
                error: error.status === 401 ? LOGIN_MESSAGE : error.message
            });
        }
    }

    return (
        <div className="chat-window">
            {/* Missing roadmap essentials: a notice pointing to the existing
                dashboard options, above a conversation that stays open. */}
            {roadmapBlocked && (
                <PortfolioReadinessNotice missing={readiness.missing} />
            )}
            <>
                    {isGenerating && (
                        <div className="chat-loading" role="status">
                            <span className="chat-spinner" aria-hidden="true" />
                            <div>
                                <p className="chat-loading-title">Building your personalized career roadmap…</p>
                                <p className="chat-loading-sub">
                                    Analyzing your portfolio and researching courses,
                                    programs, and certificates. This can take up to a minute.
                                </p>
                            </div>
                        </div>
                    )}

                    {portfolioChanged && !isGenerating && !roadmapBlocked && (
                        <div className="chat-portfolio-changed" role="status">
                            <p>
                                Your portfolio has changed since your roadmap was
                                approved. Your current roadmap stays as it is
                                unless you approve a new one.
                            </p>
                            <button
                                type="button"
                                disabled={isLoading}
                                onClick={() => handleSend(UPDATE_ROADMAP_MESSAGE)}
                            >
                                Generate updated roadmap
                            </button>
                        </div>
                    )}

                    <MessageList
                        messages={messages}
                        isLoading={isLoading}
                        onDecide={handleDecide}
                    />

                    {isComparing && (
                        <div className="chat-loading" role="status">
                            <span className="chat-spinner" aria-hidden="true" />
                            <div>
                                <p className="chat-loading-title">Comparing AI recommendations…</p>
                                <p className="chat-loading-sub">
                                    Our AI models are evaluating your profile and career goals to provide
                                    complementary recommendations. This may take a little longer than a
                                    standard response.
                                </p>
                            </div>
                        </div>
                    )}

                    {isLoading && !isComparing && (
                        <div className="chat-loading" role="status">
                            <span className="chat-spinner" aria-hidden="true" />
                            <div>
                                <p className="chat-loading-title">Generating personalized guidance…</p>
                                <p className="chat-loading-sub">
                                    Reviewing your profile, projects and interests — this can take a few seconds.
                                </p>
                            </div>
                        </div>
                    )}

                    <ChatInput
                        onSend={handleSend}
                        onCompare={handleCompare}
                        disabled={isLoading || isGenerating || isComparing}
                    />
            </>
        </div>
    );
}
