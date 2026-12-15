const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const User = require("../models/User");
const Rating = require("../models/Rating");
const Friend = require("../models/Friend");
const Statistic = require("../models/Statistic");
const crypto = require("crypto");

passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GMAIL_CLIENT_ID,
      clientSecret: process.env.GMAIL_CLIENT_SECRET,
      callbackURL: process.env.GOOGLE_CALLBACK_URL,
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const email = profile.emails?.[0]?.value;
        if (!email) {
          return done(new Error("No email from Google"), null);
        }

        // 1. Email se user dhundo
        let user = await User.findOne({ email });

        if (user) {
          // Existing user — bas profile image update karo (agar khaali hai)
          if (!user.profileImage && profile.photos?.[0]?.value) {
            user.profileImage = profile.photos[0].value;
          }
          // Google se aaya hai toh verified maano
          if (!user.isVerified) {
            user.isVerified = true;
          }
          await user.save();
          return done(null, user);
        }

        // 2. Naya user banao
        const tempUsername =
          "user_" +
          Date.now() +
          "_" +
          crypto.randomBytes(3).toString("hex");

        const dummyPassword = crypto.randomBytes(32).toString("hex");

        user = await User.create({
          email,
          password: dummyPassword, // Dummy — Google se login karega, password se nahi
          username: tempUsername,
          fullName: profile.displayName || "",
          profileImage: profile.photos?.[0]?.value || "",
          profileSetup: false,
          isVerified: true, // Google ne email verify kar diya
        });

        // 3. Related documents banao (jaise normal register me hote hain)
        await Rating.create({ user: user._id });
        await Friend.create({ user: user._id });
        await Statistic.create({ user: user._id });

        return done(null, user);
      } catch (err) {
        console.error("Google Strategy error:", err);
        return done(err, null);
      }
    }
  )
);

// (Optional) Serialize/Deserialize — agar session use kar rahe ho
passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id);
    done(null, user);
  } catch (err) {
    done(err, null);
  }
});

module.exports = passport;