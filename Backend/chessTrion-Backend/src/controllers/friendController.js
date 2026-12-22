const User = require("../models/User");
const Friend = require("../models/Friend");

async function searchUsers(req, res) {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) return res.json({ success: true, users: [] });
    const users = await User.find({
      username: { $regex: q.trim(), $options: "i" },
      _id: { $ne: req.session.user.id }
    })
      .select("username fullName country")
      .limit(10)
      .lean();
    res.json({ success: true, users });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

async function sendFriendRequest(req, res) {
  try {
    const { userId } = req.body;
    const myId = req.session.user.id;

    if (userId === myId) return res.json({ success: false, message: "Cannot add yourself." });

    const targetUser = await User.findById(userId);
    const targetFriend = await Friend.findOne({ user: userId });
    if (!targetUser || !targetFriend) return res.json({ success: false, message: "User not found." });

    if (targetFriend.friends.includes(myId)) return res.json({ success: false, message: "Already friends." });
    if (targetFriend.friendRequests.includes(myId)) return res.json({ success: false, message: "Request already sent." });

    targetFriend.friendRequests.push(myId);
    await targetFriend.save();

    // 🔔 Notify target user
    if (req.app.locals.addNotification) {
      try {
        const sender = await User.findById(myId).select("username").lean();
        req.app.locals.addNotification(userId, {
          type: "friend_request",
          title: "New Friend Request",
          text: `${sender?.username || "Someone"} sent you a friend request`,
          meta: { fromUserId: myId, fromUsername: sender?.username },
        });
      } catch (e) { /* non-critical */ }
    }

    res.json({ success: true, message: "Friend request sent!" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

async function acceptFriendRequest(req, res) {
  try {
    const { userId } = req.body;
    const myId = req.session.user.id;

    const me = await Friend.findOne({ user: myId });
    const them = await Friend.findOne({ user: userId });
    if (!me || !them) return res.json({ success: false, message: "User not found." });

    me.friendRequests = me.friendRequests.filter((id) => id.toString() !== userId);
    if (!me.friends.some((id) => id.toString() === userId)) me.friends.push(userId);
    if (!them.friends.some((id) => id.toString() === myId)) them.friends.push(myId);

    await me.save();
    await them.save();

    // 🔔 Notify original sender that request was accepted
    if (req.app.locals.addNotification) {
      try {
        const accepter = await User.findById(myId).select("username").lean();
        req.app.locals.addNotification(userId, {
          type: "friend_accepted",
          title: "Friend Request Accepted",
          text: `${accepter?.username || "Someone"} accepted your friend request`,
          meta: { fromUserId: myId, fromUsername: accepter?.username },
        });
      } catch (e) { /* non-critical */ }
    }

    res.json({ success: true, message: "Friend added!" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

async function declineFriendRequest(req, res) {
  try {
    const { userId } = req.body;
    const myId = req.session.user.id;
    await Friend.findOneAndUpdate({ user: myId }, { $pull: { friendRequests: userId } });
    res.json({ success: true, message: "Request declined." });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

async function removeFriend(req, res) {
  try {
    const { userId } = req.body;
    const myId = req.session.user.id;
    await Friend.findOneAndUpdate({ user: myId }, { $pull: { friends: userId } });
    await Friend.findOneAndUpdate({ user: userId }, { $pull: { friends: myId } });
    res.json({ success: true, message: "Friend removed." });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

async function getFriendRequests(req, res) {
  try {
    const me = await Friend.findOne({ user: req.session.user.id })
      .populate("friendRequests", "username fullName country")
      .lean();
    res.json({ success: true, requests: me.friendRequests });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

module.exports = {
  searchUsers, sendFriendRequest, acceptFriendRequest,
  declineFriendRequest, removeFriend, getFriendRequests,
};