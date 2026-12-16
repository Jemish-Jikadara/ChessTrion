import { useCallback, useEffect, useRef, useState } from 'react';
import { getSocket } from '../lib/socket';

export default function useGlobalChat({ user } = {}) {
  const [messages, setMessages] = useState([]);
  const [connected, setConnected] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const socketRef = useRef(null);
  const openRef = useRef(false);

  useEffect(() => {
    openRef.current = isOpen;
    if (isOpen) {
      setUnreadCount(0);
    }
  }, [isOpen]);

  useEffect(() => {
    const socket = getSocket();
    socketRef.current = socket;

    const onHistory = (history) => {
      if (Array.isArray(history)) {
        setMessages(history);
      }
    };

    const onGlobalMessage = (msg) => {
      setMessages((prev) => {
        // Duplicate check (id se)
        if (prev.some((m) => m.id === msg.id)) return prev;
        const next = [...prev, msg];
        // Max 100 messages client side bhi
        return next.length > 100 ? next.slice(-100) : next;
      });

      // Agar chat panel band hai, toh unread count badhao
      if (!openRef.current) {
        setUnreadCount((c) => c + 1);
      }
    };

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);

    socket.on('globalChatHistory', onHistory);
    socket.on('globalMessage', onGlobalMessage);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);

    // Agar already connected hai
    if (socket.connected) setConnected(true);

    return () => {
      socket.off('globalChatHistory', onHistory);
      socket.off('globalMessage', onGlobalMessage);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, []);

  const sendMessage = useCallback((text) => {
    if (!text || !text.trim()) return;
    if (!socketRef.current) return;

    socketRef.current.emit('sendGlobalMessage', {
      sender: user?.username || 'Guest',
      message: text.trim(),
      avatar: user?.username?.charAt(0)?.toUpperCase() || 'G',
    });
  }, [user]);

  const toggleChat = useCallback(() => {
    setIsOpen((prev) => !prev);
  }, []);

  const closeChat = useCallback(() => {
    setIsOpen(false);
  }, []);

  return {
    messages,
    connected,
    unreadCount,
    isOpen,
    sendMessage,
    toggleChat,
    closeChat,
    setOpen: setIsOpen,
  };
}