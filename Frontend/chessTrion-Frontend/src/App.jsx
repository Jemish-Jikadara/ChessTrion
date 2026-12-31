import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import PrivateRoute from './components/PrivateRoute';
import { Analytics } from "@vercel/analytics/react";
import ChallengePopup from './components/ChallengePopup';
import NotificationPopup from './components/NotificationPopup';

import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import SetupProfile from './pages/SetupProfile';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Profile from './pages/Profile';
import Settings from './pages/Settings';
import Play from './pages/Play';
import Leaderboard from './pages/Leaderboard';
import PublicProfile from './pages/PublicProfile';
import Friends from './pages/Friends';
import About from './pages/About';
import EditProfile from './pages/EditProfile';
import OnlinePlay from './pages/OnlinePlay';
import Online from './pages/Online';
import Replay from './pages/Replay';
import GameReview from './pages/GameReview';
import Status from './pages/Status';
import CheckEmail from './pages/CheckEmail';
import TermsOfService from './pages/TermsOfService';
import PrivacyPolicy from './pages/PrivacyPolicy';
import VerifyEmail from './pages/VerifyEmail';
import AdminPanel from './pages/AdminPanel';
import LiveGames from './pages/LiveGames';
import Spectate from './pages/Spectate';
import Messages from './pages/Messages'
import AiCoach from './pages/AiCoach';
import Tournaments from './pages/Tournaments';
import TournamentDetail from './pages/TournamentDetail';
import Achievements from './pages/Achievements';
import Puzzles from './pages/Puzzles';

function HomeWrapper() {
  const { user } = useAuth();
  return <Home currentUser={user} />;
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<HomeWrapper />} />
            <Route path="login" element={<Login />} />
            <Route path="register" element={<Register />} />
            <Route path="setup-profile" element={<SetupProfile />} />
            <Route path="check-email" element={<CheckEmail />} />
            <Route path="forgot-password" element={<ForgotPassword />} />
            <Route path="reset-password/:token" element={<ResetPassword />} />
            <Route path="leaderboard" element={<Leaderboard />} />
            <Route path="u/:username" element={<PublicProfile />} />
            <Route path="about" element={<About />} />
            <Route path="verify-email/:token" element={<VerifyEmail />} />
            <Route path="terms-of-service" element={<TermsOfService />} />
            <Route path="privacy-policy" element={<PrivacyPolicy />} />

            {/* Public tournament pages — anyone can browse */}
            <Route path="tournaments" element={<Tournaments />} />
            <Route path="tournaments/:id" element={<TournamentDetail />} />

            <Route element={<PrivateRoute />}>
              <Route path="play" element={<Play />} />
              <Route path="online" element={<Online />} />
              <Route path="online/play" element={<OnlinePlay />} />
              <Route path="profile" element={<Profile />} />
              <Route path="profile/status" element={<Status />} />
              <Route path="edit-profile" element={<EditProfile />} />
              <Route path="settings" element={<Settings />} />
              <Route path="friends" element={<Friends />} />
              <Route path="game/:id/review" element={<GameReview />} />
              <Route path="game/:id" element={<Replay />} />
              <Route path="admin" element={<AdminPanel />} />
              <Route path="live-games" element={<LiveGames />} />
              <Route path="watch/:roomId" element={<Spectate />} />
              <Route path="messages" element={<Messages />} />
              <Route path="ai-coach" element={<AiCoach />} />
              <Route path="achievements" element={<Achievements />} />
              <Route path="puzzles" element={<Puzzles />} />
            </Route>

            <Route path="*" element={<Navigate to="/" />} />
          </Route>
        </Routes>

        <ChallengePopup />
        <NotificationPopup />
      </BrowserRouter>
      <Analytics />
    </AuthProvider>
  );
}

export default App;