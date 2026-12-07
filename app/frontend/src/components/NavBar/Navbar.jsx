import { useState } from 'react';
import './Navbar.css';
import logo from '../../assets/light-logo-p.png';
import darkLogo from '../../assets/dark-logo-P.png';
import { NavLink, Link, useNavigate } from 'react-router-dom'
import { getToken, logout } from '../../lib/api';

const NAV_LINKS = [
    { to: '/account/dashboard', label: 'Dashboard', auth: true },
    { to: '/roadmap', label: 'Career Roadmap' },
    { to: '/explore', label: 'Explore Projects' },
    { to: '/portfolio', label: 'Your Portfolio' },
    { to: '/account/setup', label: 'Account', auth: true },
];

function Navbar({ darkMode, setDarkMode }) {
    const navigate = useNavigate();
    const [menuOpen, setMenuOpen] = useState(false);
    // Navbar re-renders on every route change, so this stays current after login/logout.
    const isLoggedIn = Boolean(getToken());

    async function handleLogout() {
        setMenuOpen(false);
        await logout().catch(() => {});
        navigate('/login');
    }

    function navClass({ isActive }) {
        return isActive ? 'nav-link active' : 'nav-link';
    }

    return (
        <nav className="navbar" aria-label="Main navigation">
            <Link to="/" className="navbar-brand" onClick={() => setMenuOpen(false)}>
                <img src={darkMode ? darkLogo : logo} alt="CareerGPS logo" className="navbar-logo" />
                <span className="navbar-name">Projectory</span>
            </Link>

            <button
                className="nav-menu-btn"
                aria-expanded={menuOpen}
                aria-controls="nav-menu"
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                onClick={() => setMenuOpen(open => !open)}
            >
                <span className="nav-menu-icon" aria-hidden="true" />
            </button>

            <div id="nav-menu" className={menuOpen ? 'nav-menu open' : 'nav-menu'}>
                {!isLoggedIn && (
                    <NavLink to="/" end className={navClass} onClick={() => setMenuOpen(false)}>
                        Home
                    </NavLink>
                )}
                {NAV_LINKS.map(({ to, label, auth }) => (
                    (!auth || isLoggedIn) && (
                        <NavLink key={to} to={to} className={navClass} onClick={() => setMenuOpen(false)}>
                            {label}
                        </NavLink>
                    )
                ))}

                <div className="nav-actions">
                    <button
                        className="nav-icon-btn"
                        onClick={() => setDarkMode(!darkMode)}
                        aria-label={darkMode ? '☀️ Light Mode' : '🌙 Dark Mode'}
                        title={darkMode ? 'Light Mode' : 'Dark Mode'}
                    >
                        {darkMode ? '☀️' : '🌙'}
                    </button>
                    {isLoggedIn ? (
                        <button className="btn btn-secondary btn-small" onClick={handleLogout}>
                            Log Out
                        </button>
                    ) : (
                        <NavLink to="/login" className="btn btn-primary btn-small" onClick={() => setMenuOpen(false)}>
                            Log In
                        </NavLink>
                    )}
                </div>
            </div>
        </nav>
    );
}

export default Navbar;
