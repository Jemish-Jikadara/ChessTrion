import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getSocket } from '../lib/socket';

const ChallengePopup = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [challenge, setChallenge] = useState(null);
  const [countdown, setCountdown] = useState(60);
  const [phase, setPhase] = useState('dropping'); // 'dropping' | 'settled'
  const [show, setShow] = useState(false);
  const countdownRef = useRef(null);
  const socketRef = useRef(null);
  const settleTimerRef = useRef(null);

  // Register challengeReceived / expired / cancelled handlers (always on)
  useEffect(() => {
    if (!user) return;
    const socket = getSocket();
    socketRef.current = socket;

    const onReceived = (data) => {
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
      setPhase('dropping');
      setChallenge(data);
      setShow(true);
      const sec = Math.max(0, Math.floor((data.expiresAt - Date.now()) / 1000));
      setCountdown(sec);
      settleTimerRef.current = setTimeout(() => {
        setPhase('settled');
      }, 850);
    };

    const onExpired = () => {
      clearInterval(countdownRef.current);
      setShow(false);
      setTimeout(() => setChallenge(null), 400);
    };

    const onCancelled = () => {
      clearInterval(countdownRef.current);
      setShow(false);
      setTimeout(() => setChallenge(null), 400);
    };

    socket.on('challengeReceived', onReceived);
    socket.on('challengeExpired', onExpired);
    socket.on('challengeCancelled', onCancelled);

    return () => {
      socket.off('challengeReceived', onReceived);
      socket.off('challengeExpired', onExpired);
      socket.off('challengeCancelled', onCancelled);
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    };
  }, [user]);

  // Register matchFound handler ONLY when we have an active challenge,
  // so the challenger (who has no challenge popup) doesn't navigate twice.
  useEffect(() => {
    if (!challenge) return;
    const socket = getSocket();

    const onMatchFound = ({ roomId, color, opponent, timeControl }) => {
      sessionStorage.setItem('onlineRoomId', roomId);
      sessionStorage.setItem('onlineColor', color);
      sessionStorage.setItem('onlineOpponent', JSON.stringify(opponent));
      sessionStorage.setItem('onlineTimeControl', JSON.stringify(timeControl));
      sessionStorage.removeItem('onlineMoves');
      sessionStorage.removeItem('onlineWhiteTime');
      sessionStorage.removeItem('onlineBlackTime');
      clearInterval(countdownRef.current);
      setShow(false);
      setTimeout(() => {
        setChallenge(null);
        navigate('/online/play');
      }, 250);
    };

    socket.on('matchFound', onMatchFound);
    return () => socket.off('matchFound', onMatchFound);
  }, [challenge, navigate]);

  useEffect(() => {
    if (!challenge) return;
    countdownRef.current = setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(countdownRef.current);
  }, [challenge]);

  const handleAccept = () => {
    if (!challenge) return;
    socketRef.current?.emit('respondChallenge', {
      challengeId: challenge.challengeId,
      accept: true,
    });
  };

  const handleDecline = () => {
    if (!challenge) return;
    socketRef.current?.emit('respondChallenge', {
      challengeId: challenge.challengeId,
      accept: false,
    });
    clearInterval(countdownRef.current);
    setShow(false);
    setTimeout(() => setChallenge(null), 400);
  };

  if (!challenge) return null;

  const { from, timeControl } = challenge;
  const timeLabel = timeControl.label || `${timeControl.minutes}+${timeControl.increment}`;
  const isSettled = phase === 'settled';

  return (
    <>
      <style>{`
        @keyframes gooey-drop {
          0%   { transform: translate3d(0, -260px, 0) scale(0.35, 1.5); opacity: 0; }
          20%  { opacity: 1; }
          55%  { transform: translate3d(0, 14px, 0) scale(1.06, 0.88); }
          72%  { transform: translate3d(0, -6px, 0) scale(0.97, 1.04); }
          86%  { transform: translate3d(0, 4px, 0) scale(1.02, 0.98); }
          100% { transform: translate3d(0, 0, 0) scale(1, 1); }
        }
        @keyframes droplet-lead {
          0%   { transform: translate(-50%, -220px) scale(0.35); opacity: 0; }
          25%  { opacity: 1; transform: translate(-50%, -60px) scale(1.2); }
          50%  { transform: translate(-50%, -6px) scale(1.05); }
          78%  { transform: translate(-50%, -2px) scale(0.75); opacity: 0.7; }
          100% { transform: translate(-50%, -2px) scale(0.15); opacity: 0; }
        }
        @keyframes liquid-float {
          0%, 100% { transform: translateY(0); }
          50%      { transform: translateY(-2px); }
        }
        @keyframes accept-pulse {
          0%, 100% { box-shadow: 0 0 18px rgba(0,229,255,0.5), inset 0 0 8px rgba(255,255,255,0.4); }
          50%      { box-shadow: 0 0 26px rgba(0,229,255,0.85), inset 0 0 12px rgba(255,255,255,0.6); }
        }
      `}</style>

      {/* Hidden SVG defining the gooey filter */}
      <svg
        style={{ position: 'fixed', width: 0, height: 0, pointerEvents: 'none' }}
        aria-hidden="true"
      >
        <defs>
          <filter id="gooey-challenge-filter" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="10" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10"
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>

      {/* Fixed top-center wrapper */}
      <div
        style={{
          position: 'fixed',
          top: '20px',
          left: 0,
          right: 0,
          display: 'flex',
          justifyContent: 'center',
          zIndex: 900,
          pointerEvents: 'none',
          opacity: show ? 1 : 0,
          transition: 'opacity 0.35s ease',
        }}
      >
        <div style={{ width: 'min(94vw, 440px)', position: 'relative' }}>
          {/* Gooey filter layer — background blob only, no text */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              filter: isSettled ? 'none' : 'url(#gooey-challenge-filter)',
              transition: 'filter 0.25s ease-out',
              pointerEvents: 'none',
            }}
          >
            {!isSettled && (
              <div
                style={{
                  position: 'absolute',
                  top: '-6px',
                  left: '50%',
                  width: '54px',
                  height: '54px',
                  background: 'linear-gradient(135deg, #00e5ff, #8b5cf6)',
                  borderRadius: '50%',
                  transform: 'translate(-50%, 0)',
                  animation: 'droplet-lead 0.85s cubic-bezier(0.34, 1.56, 0.64, 1) forwards',
                  boxShadow: '0 0 24px rgba(0,229,255,0.7)',
                }}
              />
            )}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'linear-gradient(180deg, #00e5ff 0%, #8b5cf6 100%)',
                borderRadius: '14px',
                animation: isSettled
                  ? 'liquid-float 3s ease-in-out infinite'
                  : 'gooey-drop 0.9s cubic-bezier(0.34, 1.56, 0.64, 1) forwards',
                boxShadow:
                  '0 12px 40px rgba(0,229,255,0.4), 0 0 60px rgba(139,92,246,0.3)',
              }}
            />
          </div>

          {/* Content layer — crisp, always on top */}
          <div
            style={{
              position: 'relative',
              padding: '16px 16px 14px',
              borderRadius: '14px',
              background:
                'linear-gradient(180deg, rgba(8,8,26,0.94), rgba(8,8,26,0.98))',
              border: '1px solid rgba(0,229,255,0.4)',
              backdropFilter: 'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
              opacity: isSettled ? 1 : 0,
              transform: isSettled ? 'translateY(0)' : 'translateY(-12px)',
              transition: 'opacity 0.35s ease, transform 0.35s ease',
              pointerEvents: isSettled ? 'auto' : 'none',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, #00e5ff, #8b5cf6)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: 'Orbitron, sans-serif',
                  fontWeight: 800,
                  fontSize: '16px',
                  color: '#050510',
                  boxShadow: '0 0 16px rgba(0,229,255,0.6)',
                  flexShrink: 0,
                }}
              >
                {from.username?.charAt(0)?.toUpperCase() || '?'}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontFamily: 'Chakra Petch, sans-serif',
                    fontSize: '9.5px',
                    letterSpacing: '0.24em',
                    color: '#00e5ff',
                    textTransform: 'uppercase',
                    fontWeight: 700,
                    marginBottom: '2px',
                  }}
                >
                  ⚔ Challenge
                </div>
                <div
                  style={{
                    fontFamily: 'Orbitron, sans-serif',
                    fontSize: '14px',
                    fontWeight: 800,
                    color: '#fff',
                    letterSpacing: '0.02em',
                    textTransform: 'uppercase',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {from.username} challenges you
                </div>
              </div>
              <div
                style={{
                  fontFamily: 'Orbitron, sans-serif',
                  fontSize: '20px',
                  fontWeight: 800,
                  color: countdown <= 10 ? '#ff6bb0' : '#00e5ff',
                  letterSpacing: '0.06em',
                  textShadow:
                    countdown <= 10
                      ? '0 0 14px rgba(255,45,149,0.6)'
                      : '0 0 14px rgba(0,229,255,0.6)',
                  fontVariantNumeric: 'tabular-nums',
                  flexShrink: 0,
                }}
              >
                {countdown}s
              </div>
            </div>

            <div
              style={{
                background: 'rgba(0,229,255,0.05)',
                border: '1px solid rgba(0,229,255,0.2)',
                borderRadius: '8px',
                padding: '8px 12px',
                marginBottom: '12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontFamily: 'Chakra Petch, sans-serif',
                fontSize: '11px',
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
              }}
            >
              <span style={{ color: '#7d8ba8', fontWeight: 700 }}>Time Control</span>
              <span style={{ color: '#a8f8ff', fontWeight: 800, fontSize: '13px' }}>
                {timeLabel} · {timeControl.mode}
              </span>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={handleAccept}
                style={{
                  flex: 1,
                  padding: '10px',
                  background: 'linear-gradient(90deg, #00e5ff, #a8f8ff)',
                  border: 'none',
                  borderRadius: '6px',
                  color: '#050510',
                  fontFamily: 'Chakra Petch, sans-serif',
                  fontWeight: 800,
                  fontSize: '11.5px',
                  letterSpacing: '0.16em',
                  textTransform: 'uppercase',
                  cursor: 'pointer',
                  animation: 'accept-pulse 2s ease-in-out infinite',
                }}
              >
                ✓ Accept
              </button>
              <button
                type="button"
                onClick={handleDecline}
                style={{
                  flex: 1,
                  padding: '10px',
                  background: 'rgba(255,45,149,0.06)',
                  border: '1px solid rgba(255,45,149,0.4)',
                  borderRadius: '6px',
                  color: '#ff6bb0',
                  fontFamily: 'Chakra Petch, sans-serif',
                  fontWeight: 800,
                  fontSize: '11.5px',
                  letterSpacing: '0.16em',
                  textTransform: 'uppercase',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'rgba(255,45,149,0.14)';
                  e.currentTarget.style.borderColor = 'rgba(255,45,149,0.7)';
                  e.currentTarget.style.color = '#ff9ecb';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'rgba(255,45,149,0.06)';
                  e.currentTarget.style.borderColor = 'rgba(255,45,149,0.4)';
                  e.currentTarget.style.color = '#ff6bb0';
                }}
              >
                ✕ Decline
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default ChallengePopup;