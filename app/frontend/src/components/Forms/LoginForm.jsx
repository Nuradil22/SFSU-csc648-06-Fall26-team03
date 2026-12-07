import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './Form.css';
import { login, saveAuth } from '../../lib/api';

function LoginForm({ isReturningUser, setIsReturningUser }) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const navigate = useNavigate();

    async function handleSubmit(e) {
        e.preventDefault();
        setError('');
        setIsSubmitting(true);

        try {
            const data = await login({ email, password });
            saveAuth(data);
            navigate('/account/dashboard');
        } catch (err) {
            setError(err.message);
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <form className='form' onSubmit={handleSubmit}>
            <div className="box form-box">
                <h1 className="box-header">Welcome Back!</h1>
                <p className="form-subtitle">Log in to continue your adventure</p>

                <div className="fields">
                    <div className="field-group">
                        <label htmlFor="login-email">Email</label>
                        <input
                            id="login-email"
                            type="email"
                            placeholder="Email"
                            className="field"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            autoComplete="email"
                            required
                        />
                    </div>
                    <div className="field-group">
                        <label htmlFor="login-password">Password</label>
                        <input
                            id="login-password"
                            type="password"
                            placeholder="Password"
                            className="field"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete="current-password"
                            required
                        />
                    </div>
                </div>

                {error && <p className="alert alert-error form-error" role="alert">{error}</p>}

                <button type="submit" className="btn btn-primary form-submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Logging In...' : 'Log In'}
                </button>
                <button type="button" className="form-switch" onClick={() => setIsReturningUser(!isReturningUser)}>
                    No account? Sign up here!
                </button>
            </div>
        </form>
    );
}

export default LoginForm;
