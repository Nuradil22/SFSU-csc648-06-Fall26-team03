import './Footer.css';
import { NavLink } from 'react-router-dom'

function Footer(){
    return(
        <footer className="footer">
            <div className="footer-inner">
                <div className="footer-brand">
                    <span className="footer-name">Projectory</span>
                    <p className="footer-tagline">
                        Student portfolios, project showcases, and career roadmaps — built at SFSU.
                    </p>
                </div>

                <nav className="footer-column" aria-label="Account links">
                    <h2 className="footer-heading">Account</h2>
                    <NavLink to="/account/setup" end>Account Setup</NavLink>
                    <NavLink to="/account/dashboard" end>Dashboard</NavLink>
                </nav>

                <nav className="footer-column" aria-label="Resource links">
                    <h2 className="footer-heading">Resources</h2>
                    <NavLink to="/resources/certificates" end>SFSU Certificate Programs</NavLink>
                    <NavLink to="/explore" end>Explore Projects</NavLink>
                    <NavLink to="/" end>About Projectory</NavLink>
                </nav>
            </div>
        </footer>
    );
}

export default Footer;
