import { useCallback, useEffect, useRef, useState } from "react";
import { getSocket } from "../lib/socket";
import api from "../api/axios";

export default function useMessages({ user } = {}) {
  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [loading, setLoading] = useState(false);
  const socketRef = useRef(null);

  const myId = user?.id || user?._id;

  // Load conversations
  const loadConversations = useCallback(async () => {
    try {
      const res = await api.get("/api/messages/conversations");
      setConversations(res.data.conversations || []);
    } catch (err) {
      console.error("Load conversations error:", err);
    }
  }, []);

  // Load messages with a friend
  const loadMessages = useCallback(async (otherUserId) => {
    if (!otherUserId) return;
    setLoading(true);
    try {
      const res = await api.get(`/api/messages/${otherUserId}`);
      setMessages(res.data.messages || []);
      setActiveChat(res.data.otherUser);
    } catch (err) {
      console.error("Load messages error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Send message
  const sendMessage = useCallback(
    (toUserId, text) => {
      if (!text?.trim() || !toUserId) return;

      const socket = getSocket();
      socketRef.current = socket;

      socket.emit("sendDirectMessage", {
        toUserId,
        message: text.trim(),
      });
    },
    []
  );

  // Socket listeners
  useEffect(() => {
    if (!myId) return;
    const socket = getSocket();
    socketRef.current = socket;

    const onReceived = (payload) => {
      // If chat is open with this sender, add to messages
      if (activeChat && String(payload.sender) === String(activeChat._id)) {
        setMessages((prev) => [...prev, payload]);
        // Mark as read
        socket.emit("markDirectMessageRead", { fromUserId: payload.sender });
      }
      // Refresh conversations
      loadConversations();
    };

    const onSent = (payload) => {
      // Add to current chat if open
      if (activeChat && String(payload.receiver) === String(activeChat._id)) {
        setMessages((prev) => [...prev, payload]);
      }
      loadConversations();
    };

    socket.on("directMessageReceived", onReceived);
    socket.on("directMessageSent", onSent);

    return () => {
      socket.off("directMessageReceived", onReceived);
      socket.off("directMessageSent", onSent);
    };
  }, [myId, activeChat, loadConversations]);

  useEffect(() => {
    if (myId) loadConversations();
  }, [myId, loadConversations]);

  return {
    conversations,
    messages,
    activeChat,
    loading,
    loadMessages,
    sendMessage,
    loadConversations,
  };
}