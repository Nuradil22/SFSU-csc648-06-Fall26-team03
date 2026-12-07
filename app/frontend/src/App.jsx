import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';

import './App.css';
import Navbar from "./components/NavBar/Navbar";
import Footer from "./components/Footer/Footer";

import About from "./pages/About";
import Login from "./pages/Login";
import Roadmap from "./pages/Roadmap";
import Portfolio from "./pages/Portfolio";
import CreateProject from "./pages/CreateProject";
import AccountSetup from "./pages/AccountSetup";
import Certificates from "./pages/Certificates";
import Explore from "./pages/Explore";
import ProjectWorkspace from "./pages/ProjectWorkspace";
import SharedPortfolio from "./pages/SharedPortfolio";
import Dashboard from "./pages/Dashboard";

const THEME_KEY = 'theme';

function initialDarkMode() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

function NotFound() {
    return (
        <main className="page">
            <div className="empty-state">
                <h1>Page not found</h1>
                <p>The page you're looking for doesn't exist or may have moved.</p>
                <p><Link className="btn btn-primary" to="/explore">Explore projects</Link></p>
            </div>
        </main>
    );
}

function App() {
    const [darkMode, setDarkMode] = useState(initialDarkMode);

    useEffect(() => {
        localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
    }, [darkMode]);

    return (
        <BrowserRouter>
            <div className={darkMode ? "app dark" : "app"}>
                <Navbar
                    darkMode={darkMode}
                    setDarkMode={setDarkMode}
                />

                <Routes>
                    <Route path="/" element={<About />} />
                    <Route path="/about" element={<About />} />
                    <Route path="/login" element={<Login darkMode={darkMode}/>} />
                    <Route path="/account/setup" element={<AccountSetup darkMode={darkMode}/>} />
                    <Route path="/account/dashboard" element={<Dashboard darkMode={darkMode}/>} />
                    <Route path="/roadmap" element={<Roadmap darkMode={darkMode}/>} />
                    <Route path="/portfolio" element={<Portfolio darkMode={darkMode}/>} />
                    <Route path="/projects/new" element={<CreateProject darkMode={darkMode}/>} />
                    <Route path="/projects/:id/edit" element={<CreateProject darkMode={darkMode}/>} />
                    <Route path="/projects/:id" element={<ProjectWorkspace darkMode={darkMode}/>} />
                    <Route path="/explore" element={<Explore darkMode={darkMode}/>} />
                    <Route path="/p/:shareToken" element={<SharedPortfolio darkMode={darkMode}/>} />
                    <Route path="/resources/certificates" element={<Certificates darkMode={darkMode} />} />
                    <Route path="*" element={<NotFound />} />
                </Routes>
                <Footer />
            </div>
        </BrowserRouter>
    );
}

export default App
