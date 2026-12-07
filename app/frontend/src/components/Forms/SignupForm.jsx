import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './Form.css';
import { signup, saveAuth } from '../../lib/api';

function SignupForm({ isReturningUser, setIsReturningUser }) {
    const [name, setName] = useState('');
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
            const data = await signup({ name, email, password });
            saveAuth(data);
            navigate('/account/setup');
        } catch (err) {
            setError(err.message);
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <form className='form' onSubmit={handleSubmit}>
            <div className="box form-box">
                <h1 className="box-header">Create an Account:</h1>
                <p className="form-subtitle">Your Journey Begins Here!</p>

                <div className="fields">
                    <div className="field-group">
                        <label htmlFor="signup-name">Name</label>
                        <input
                            id="signup-name"
                            type="text"
                            placeholder="Name"
                            className="field"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            autoComplete="name"
                            required
                        />
                    </div>
                    <div className="field-group">
                        <label htmlFor="signup-email">Email</label>
                        <input
                            id="signup-email"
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
                        <label htmlFor="signup-password">Password</label>
                        <input
                            id="signup-password"
                            type="password"
                            placeholder="Password"
                            className="field"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete="new-password"
                            aria-describedby="signup-password-hint"
                            required
                        />
                        <p id="signup-password-hint" className="field-hint">
                            At least 8 characters, with at least one letter and one number.
                        </p>
                    </div>
                </div>

                {error && <p className="alert alert-error form-error" role="alert">{error}</p>}

                <button type="submit" className="btn btn-primary form-submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Signing Up...' : 'Sign Up'}
                </button>
                <button type="button" className="form-switch" onClick={() => setIsReturningUser(!isReturningUser)}>
                    Already have an account?
                </button>
            </div>
        </form>
    );
}

export default SignupForm;
