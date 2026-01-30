import { v4 as uuidv4 } from "uuid";
import fs, { stat } from "fs";
import jwt from "jsonwebtoken";
import config from "../config/authindex.js";
import User from "../modals/User.js";
import OTP from "../modals/OTP.js";
import RefreshToken from "../modals/RefreshToken.js";
import { google } from "googleapis";
import bcrypt from "bcrypt";

import {
  genNumericOTP,
  hashOTP,
  hashToken,
  getRefreshExpiryDate,
  hashPassword,
  generateAccessToken,
  comparePassword,
  getAccessExpiryDate,
  generateRefreshToken,
} from "../utils/authutils/crypto.js";
import { sendOTPEmail, sendLinkEmail } from "../services/mailer.js";
import {
  validateOtp,
  validateRegisterInput,
  validateRestPasswordInput,
} from "../utils/validator.js";
import { verifyToken } from "../utils/authutils/verifyToken.js";
import cloudinary from "../utils/authutils/cloudinary.js";

import path from "path";
import { oauth2 } from "googleapis/build/src/apis/oauth2/index.js";

export const registerUser = async (req, res) => {
  try {
    const { email, username, name, password } = req.body;
    const validation = validateRegisterInput({ email, name, password });
    if (!validation.ok) {
      return res.status(400).json({
        errors: validation.errors,
      });
    }

    // create or update pending user
    let user = await User.findOne({ email });
    const tempId = uuidv4();

    if (!user) {
      user = await User.create({
        tempId,
        email,
        username,
        name,
        passwordHash: await hashPassword(password),
        isVerified: false,
      });
    } else {
      // if user exists and verified -> error
      if (user.isVerified) {
        return res.status(400).json({
          error: "User already exists",
        });
      }
      // update tempId & password
      user.tempId = tempId;
      user.name = name;
      user.username = username;
      user.passwordHash = await hashPassword(password);
      await user.save();
    }

    // create OTP
    const otpPlain = genNumericOTP(6);
    const otpHash = hashOTP(otpPlain);

    // OTP valid for 5 min
    const expiresAt = new Date(Date.now() + config.Otpexpiremin * 60 * 1000);
    // Keep otp in DB for 1hr (for tracking/resend)
    const deleteAt = new Date(Date.now() + config.OtpTTLmin * 60 * 1000); // 1hour

    // Insert OTP
    await OTP.create({
      target: email,
      type: "register",
      otpHash,
      tempId,
      expiresAt,
      deleteAt,
    });

    // send OTP via email

    try {
      await sendOTPEmail({
        to: email,
        otp: otpPlain,
        ttlMinutes: config.Otpexpiremin,
      });
    } catch (err) {
      console.log(err);
    }

    return res.status(200).json({
      ok: true,
      message: "OTP sent to email",
      tempId,
    });
  } catch (err) {
    console.error("registerUser error", err);
    return res.status(500).json({ error: "Internal server error" });
  }
};

export const verifyOTPAndCompleteRegistration = async (req, res) => {
  try {
    const { email, otp, tempId } = req.body;
    validateOtp(email, otp, tempId);
    const otpDoc = await OTP.findOne({
      target: email,
      type: "register",
      tempId,
    }).sort({ createdAt: -1 });

    if (!otpDoc)
      return res.status(400).json({
        error: "OTP not found or expired",
      });

    // check expiry
    if (otpDoc.expiresAt && otpDoc.expiresAt < new Date()) {
      await OTP.deleteMany({ target: email, type: "register" });
      return res.status(400).json({
        error: "OTP expired",
      });
    }

    const hashed = hashOTP(otp);
    if (hashed !== otpDoc.otpHash) {
      otpDoc.attempts = (otpDoc.attempts || 0) + 1;
      await otpDoc.save();
      return res.status(400).json({
        error: "Invalid OTP",
      });
    }

    // OTP OK -> mark user verified
    const user = await User.findOne({ email, tempId });
    if (!user)
      return res.status(400).json({ error: "User not found for this tempId" });

    user.isVerified = true;

    user.tempId = undefined;
    // if first user and no owner exists - keep as normal (owner is created by owner init step)
    await user.save();

    // cleanup otps
    await OTP.deleteMany({ target: email, type: "register" });

    const accessToken = generateAccessToken(
      user._id,
      user.role,
      user.roleVersion,
    ); //, user.roleVersion
    const refreshPlain = generateRefreshToken(
      user._id,
      user.role,
      user.roleVersion,
    ); //user.roleVersion
    const refreshHash = hashToken(refreshPlain);

    const expiresRefresh = getRefreshExpiryDate();
    const expiresAccess = getAccessExpiryDate();

    // const expiresRefresh = process.env.REFRESH_EXPIRES_DAYS;
    //   const expiresAccess = process.env.ACCESS_EXPIRES_IN;

    await RefreshToken.create({
      user: user._id,
      tokenHash: refreshHash,
      ip: req.ip,
      userAgent: req.headers["user-agent"],
      expiresRefresh,
    });

    // set httpOnly cookie refersh  token
    res.cookie("refreshToken", refreshPlain, {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      expiresRefresh,
      path: "/",
    });
    return res.json({
      ok: true,
      accessToken,
      expiresIn: expiresAccess,
      role: user.role,
      userId: user,
    });
  } catch (err) {
    console.error("verifyOTP error", err);
    return res.status(500).json({ error: "Internal server error" });
  }
};

export const resendOTP = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ error: "Email required" });
    }

    const user = await User.findOne({ email });

    if (!user) {
      return res.status(404).json({
        error: "No registration found",
      });
    }

    if (user.isVerified) {
      return res.status(400).json({
        error: "User already verified",
      });
    }
    ("");

    // Get latest OTP old otp doc imp to resend otp
    let otpDoc = await OTP.findOne({ target: email, type: "register" }).sort({
      createdAt: -1,
    });
    if (!otpDoc) {
      return res.status(400).json({
        error: "No OTP to resend — start registration again",
      });
    }

    // Check resend limit8
    if ((otpDoc.resendCount || 0) >= 5) {
      return res
        .status(429)
        .json({ error: "Resend limit reached (5). Try again later." });
    }

    // Generate new OTP
    const newOtp = genNumericOTP(6);
    const newHash = hashOTP(newOtp);

    // Update OTP doc
    otpDoc.otpHash = newHash;
    otpDoc.expiresAt = new Date(Date.now() + config.Otpexpiremin * 60 * 1000);
    otpDoc.deleteAt = new Date(Date.now() + config.OtpTTLmin * 60 * 1000); // refresh TTL
    otpDoc.resendCount = (otpDoc.resendCount || 0) + 1;
    otpDoc.attempts = 0;

    await otpDoc.save();

    // Send OTP
    await sendOTPEmail({
      to: email,
      otp: newOtp,
      ttlMinutes: config.Otpexpiremin,
    });

    return res.json({
      ok: true,
      message: "OTP resent",
      tempId: otpDoc.tempId,
    });
  } catch (err) {
    console.error("resendOTP error", err);
    return res.status(500).json({
      error: "Internal server error",
    });
  }
};

export const refreshAccessToken = async (req, res) => {
  try {
    const refreshToken = req.cookies?.refreshToken;
    if (!refreshToken) {
      return res.status(403).json({ message: "Refresh token is missing" });
    }

    // Verify token
    const decoded = verifyToken(refreshToken, process.env.REFRESH_SECRET);
    if (!decoded) {
      return res.status(403).json({ message: "Invalid refresh token" });
    }
    console.log("decoded", decoded);

    // Hash the plain token to match DB
    const hashedToken = hashToken(refreshToken);
    console.log("hashedToken", hashedToken);

    // Find stored token in DB
    const storedToken = await RefreshToken.findOne({
      tokenHash: hashedToken,
      user: decoded.sub,
    }).populate("user");

    if (!storedToken) {
      return res.status(403).json({ message: "Refresh token not found" });
    }

    // Reuse detection
    if (storedToken.revoked) {
      await RefreshToken.updateMany(
        { user: storedToken.user._id },
        { revoked: true },
      );

      res.clearCookie("refreshToken", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/",
      });
      return res.status(403).json({
        message:
          "Refresh token reuse detected. All sessions revoked. Please login again.",
      });
    }

    // Check expiry
    if (storedToken.expiresAt && storedToken.expiresAt < new Date()) {
      await RefreshToken.findByIdAndUpdate(storedToken._id, { revoked: true });
      res.clearCookie("refreshToken", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/",
      });
      return res
        .status(403)
        .json({ message: "Refresh token expired. Please login again." });
    }

    // Update role version
    let updatedRoleVersion = storedToken.user.roleVersion + 1;
    storedToken.user.roleVersion = updatedRoleVersion;
    await storedToken.user.save();

    // Generate new refresh token
    const newRefreshPlain = await generateRefreshToken(
      storedToken.user._id,
      storedToken.user.role,
      updatedRoleVersion,
    );
    const newRefreshHash = hashToken(newRefreshPlain);
    const newExpiresAt = getRefreshExpiryDate();

    // Update the existing token record with new token hash
    // This is the key fix - we update the SAME record instead of creating new one
    await RefreshToken.findByIdAndUpdate(storedToken._id, {
      tokenHash: newRefreshHash,
      ip: req.ip,
      userAgent: req.headers["user-agent"],
      expiresAt: newExpiresAt,
      revoked: false,
      updatedAt: new Date(),
    });

    // Issue new access token
    const newAccessToken = generateAccessToken(
      storedToken.user._id,
      storedToken.user.role,
      updatedRoleVersion,
    );

    // Set new refresh token cookie
    res.cookie("refreshToken", newRefreshPlain, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      expires: newExpiresAt,
      path: "/",
    });

    return res.status(200).json({
      ok: true,
      accessToken: newAccessToken,
      message: "Token refreshed successfully",
      role: storedToken.user.role,
      uid: storedToken.user._id,
    });
  } catch (err) {
    console.error("refreshAccessToken error", err);

    // Handle JWT specific errors
    if (err.name === "TokenExpiredError") {
      res.clearCookie("refreshToken", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
      });
      return res
        .status(403)
        .json({ message: "Refresh token expired. Please login again." });
    }

    if (err.name === "JsonWebTokenError") {
      return res.status(403).json({ message: "Invalid refresh token" });
    }

    return res
      .status(500)
      .json({ message: "Server error during token refresh" });
  }
};

export const loginController = async (req, res) => {
  try {
    const email = req.body.email;
    const password = req.body.password;

    if (!email || !password) {
      return res.status(400).json({
        message: "email and password required",
      });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(403).json({
        message: "Invalid credentials",
      });
    }

    if (user.isGoogleUser && !user.passwordHash) {
      return res.status(403).json({
        message: "Please set-password to login with email.",
      });
    }

    // assume you have comparePassword util
    const verifyPass = await comparePassword(
      password,
      user?.passwordHash || "",
    );
    if (!verifyPass) {
      return res.status(403).json({
        message: "Invalid credentials",
      });
    }

    if (!user.isVerified) {
      return res.status(403).json({
        message: "Account not verified",
      });
    }
    // generate access and refresh tokens
    const accessToken = generateAccessToken(
      user._id,
      user.role,
      user.roleVersion,
    ); //
    const refreshPlain = generateRefreshToken(
      user._id,
      user.role,
      user.roleVersion,
    ); // user.roleVersion
    const refreshHash = hashToken(refreshPlain);
    const expiresAt = getRefreshExpiryDate();
    //const expiresAt = process.env.REFRESH_EXPIRES_DAYS;

    const exisitingToken = await RefreshToken.findOne({ user: user._id });
    // console.log("exisitingToken", exisitingToken);
    if (exisitingToken) {
      await RefreshToken.updateOne(
        { user: user._id },
        {
          $set: {
            tokenHash: refreshHash,
            ip: req.ip,
            userAgent: req.headers["user-agent"],
            expiresAt,
            revoked: false,
            updatedAt: new Date(),
          },
        },
      );
    } else {
      await RefreshToken.create({
        user: user._id,
        tokenHash: refreshHash,
        ip: req.ip,
        userAgent: req.headers["user-agent"],
        expiresAt,
        revoked: false,
      });
    }

    // set httpOnly cookie refersh  token
    res.cookie("refreshToken", refreshPlain, {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      expires: expiresAt,
      path: "/",
    });

    return res.status(200).json({
      accessToken,
      expiresIn: process.env.ACCESS_EXPIRES_IN || "15m",
      message: "login successfull",
      role: user.role,
      uid: user._id,
    });
  } catch (err) {
    console.error("loginController error", err);
    return res.status(500).json({
      message: "Server error",
    });
  }
};

// logout
// Revoke current refresh token and clear cookie.
export const logoutUser = async (req, res) => {
  try {
    const refreshToken = req.cookies?.refreshToken;
    if (refreshToken) {
      const hashedToken = hashToken(refreshToken);
      await RefreshToken.findOneAndUpdate(
        { tokenHash: hashedToken },
        { revoked: true },
      );
    }

    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "none",
      path: "/",
    });

    res.clearCookie("accessToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "none",
      path: "/",
    });

    return res.status(200).json({
      ok: true,
      message: "Logged out",
    });
  } catch (err) {
    console.error("logoutUser error", err);
    return res.status(500).json({
      message: "Server error during logout",
    });
  }
};

export const isLoggedIn = async (req, res) => {
  try {
    const refreshToken = req.cookies?.refreshToken;

    if (!refreshToken) {
      return res.status(401).json({
        status: false,
        message: "No refresh token. User not logged in.",
      });
    }

    let decoded = verifyToken(refreshToken, process.env.REFRESH_SECRET);
    if (!decoded) {
      return res.status(401).json({
        status: false,
        message: "Invalid refresh token. User not logged in.",
      });
    }

    const now = Math.floor(Date.now() / 1000);
    if (decoded.exp && decoded.exp < now) {
      res.clearCookie("refreshToken", {
        httpOnly: true,
        secure: true,
        sameSite: "none",
        path: "/",
      });
      res.clearCookie("accessToken", {
        httpOnly: true,
        secure: true,
        sameSite: "none",
        path: "/",
      });
      //403 ----- for refreshToken
      return res.status(403).json({
        status: false,
        message: "Please login again. Refresh token expired.",
      });
    }

    // Refresh token exists in DB?
    const hashed = hashToken(refreshToken);
    // const existing = await RefreshToken.findOne({ tokenHash: hashed });
    const existing = await RefreshToken.findOne({
      tokenHash: hashed,
      user: decoded.sub,
    });

    if (!existing) {
      res.clearCookie("refreshToken", {
        httpOnly: true,
        secure: true,
        sameSite: "none",
        path: "/",
      });
      res.clearCookie("accessToken", {
        httpOnly: true,
        secure: true,
        sameSite: "none",
        path: "/",
      });

      return res
        .status(401)
        .json({ status: false, message: "Session invalid or expired" });
    }

    // EXTRA ROLE CHANGE CHECK (New block)
    const user = await User.findById(decoded.sub);
    if (!user) {
      return res.status(401).json({ status: false, message: "User not found" });
    }
    console.log("decoded-name", user.name);
    //console.log("decodedRoleVersion",decoded.roleVersion , "userRoleversion", user.roleVersion)

    // console.log("decoded",decoded ,"user", user)

    // If roleVersion in token ≠ DB → force logout
    if (decoded.roleVersion !== user.roleVersion) {
      res.clearCookie("refreshToken", {
        httpOnly: true,
        secure: true,
        sameSite: "none",
        path: "/",
      });
      res.clearCookie("accessToken", {
        httpOnly: true,
        secure: true,
        sameSite: "none",
        path: "/",
      });

      return res.status(401).json({
        status: false,
        message: "Your role has been updated. Please login again.",
      });
    }

    // Issue new access token (Old behavior preserved)
    const newAccessToken = generateAccessToken(
      decoded.sub,
      decoded.role,
      decoded.roleVersion,
    ); //, decoded.roleVersion

    return res.status(200).json({
      status: true,
      name: user.name,
      accessToken: newAccessToken,
      userId: decoded.sub,
      role: decoded.role,
      message: "User is logged in. New access token issued.",
    });
  } catch (err) {
    console.error("isLoggedIn error", err);
    return res.status(500).json({
      status: false,
      message: "Server error during login check.",
    });
  }
};

// admin create accound for user without : (have to integrate)
export const adminCreateAccount = async (req, res) => {
  try {
    const { email, password, name, username } = req.body; //, role

    // 1. validate fields
    if (!email || !password || !name || !username) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const emailExists = await User.findOne({ email });
    if (emailExists) {
      return res.status(401).json({
        success: false,
        message: "Email already exists",
      });
    }

    const hashedPassword = await hashPassword(password);

    const newUser = await User.create({
      email,
      name,
      username,
      passwordHash: hashedPassword,
      isVerified: true,
    });

    return res.status(201).json({
      success: true,
      message: "User created successfully by admin",
      userId: newUser._id,
    });
  } catch (error) {
    console.error("Admin Create Account Error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const forgotPassword = async (req, res) => {
  const { email } = req.body;

  try {
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: "User not found" });
    console.log("user", user);
    // Generate a short-lived JWT (expires in 15 min)
    const token = jwt.sign({ id: user._id }, process.env.RESET_PASS_SECRET, {
      // reset pass key from env
      expiresIn: "10m",
    });

    //   const resetLink = `http://localhost:3006/api/auth/reset-password?token=${token}`;
    const resetLink = `https://analyticsdevout.vercel.app/reset-password?token=${token}`;

    await sendLinkEmail({ to: email, link: resetLink });

    res.json({
      message: "Password reset email sent",
      token,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};

export const resetPassword = async (req, res) => {
  const { token, newPassword } = req.body;

  const validation = validateRestPasswordInput(newPassword);

  if (!validation.ok) {
    return res.status(400).json({
      errors: validation.errors,
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.RESET_PASS_SECRET); // reset key from env
    const user = await User.findById(decoded.id);

    // check the refresh token for the user that pressent in the bruser or not verify
    if (!user) return res.status(400).json({ message: "Invalid token" });
    console.log("user", user);
    const hashedPassword = await hashPassword(newPassword);
    user.passwordHash = hashedPassword;
    await user.save();

    res.json({ message: "Password has been reset successfully" });
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return res.status(400).json({ message: "like expired" });
    }
    res.status(400).json({ message: "Invalid or expired link" });
  }
};

export const setAvatar = async (req, res) => {
  try {
    const user = req.user;
    if (!req.file) {
      return res.status(400).json({
        status: false,
        message: "No image uploaded",
      });
    }

    if (user.avatar?.publicId) {
      await cloudinary.uploader.destroy(user.avatar.publicId);
    }

    const uploadimg = await cloudinary.uploader.upload(req.file.path, {
      folder: "avatars",
    });

    fs.unlinkSync(req.file.path);

    user.avatar = {
      url: uploadimg.secure_url,
      publicId: uploadimg.public_id,
    };

    await user.save();

    res.json({
      status: true,
      message: "avatar updated successfully",
      data: { avatar: user.avatar.url },
    });
  } catch (error) {
    console.error(error);
    if (req.file?.path) fs.unlinkSync(req.file.path);
    res.status(500).json({
      status: false,
      message: error.message,
    });
  }
};

export const updateProfile = async (req, res) => {
  try {
    const user = req.user;
    const { name, username } = req.body;

    if (!user) {
      return res.json({
        status: false,
        message: "no user found",
      });
    }

    if (!name && !username) {
      return req.status(400).json({
        status: false,
        message: "Nothing to update",
      });
    }

    // check username is unique oor not
    if (username) {
      const usernameExists = await User.findOne({ username });

      // usernameExists._id = 999
      // user._id = 123   (your ID)
      // 999 !== 123 → TRUE       cond become true dont allow
      //123!== 123 → false        cond false do allow
      if (
        usernameExists &&
        usernameExists._id.toString() !== user._id.toString()
      ) {
        return res.status(400).json({
          status: false,
          message: "Username is already taken",
        });
      }
    }
    const updateData = {
      name: name ?? undefined, //?? is the nullish coalescing operator.
      username: username ?? undefined, // if username "" mencwe its undefined=> mongo ingore dont update
    };

    const updatedUser = await User.findByIdAndUpdate(user._id, updateData, {
      new: true,
    }).select("-passwordHash");

    // await User.save();

    return res.json({
      status: true,
      message: "Profile Updated Successfully",
      user: updatedUser,
    });
  } catch (error) {
    console.error("Update profile error", error);
    return res.status(500).json({
      status: false,
      message: "Server error",
    });
  }
};

// login with google here
let webUrl = `https://analyticsdevout.vercel.app`;
let localwebUrl = `http://localhost:3000`;

export const googleLogin = async (req, res) => {
  try {
    const oauth2Client = new google.auth.OAuth2(
      process.env.CLIENT_ID,
      process.env.CLIENT_SECRET,
      process.env.REDIRECT_URI_login,
    );

    const authUrl = oauth2Client.generateAuthUrl({
      access_type: "offline",
      prompt: "consent",
      scope: [
        "https://www.googleapis.com/auth/userinfo.email",
        "https://www.googleapis.com/auth/userinfo.profile",
      ],
    });
    return res.redirect(authUrl);
  } catch (error) {
    console.error("Google Login Redirect Error:", error); // Fixed: changed 'err' to 'error'
    return res.status(500).json({
      message: "failed to initiate google login",
    });
  }
};

//new one, update refresh token code for security
// export const googleRedirect = async (req, res) => {
//   try {
//     const code = req.query.code;

//     if (!code) {
//       return res.redirect(`${webUrl}/login-failure`);
//     }

//     const oauth2Client = new google.auth.OAuth2(
//       process.env.CLIENT_ID,
//       process.env.CLIENT_SECRET,
//       process.env.REDIRECT_URI_login
//     );

//     // REQUIRED
//     oauth2Client.setCredentials({});

//     // Exchange code for tokens
//     const { tokens } = await oauth2Client.getToken(code);
//     oauth2Client.setCredentials(tokens);

//     //  Fetch user info
//     const oauth2 = google.oauth2({
//       auth: oauth2Client,
//       version: "v2",
//     });

//     const { data } = await oauth2.userinfo.get();
//     const { email, name } = data;

//     let user = await User.findOne({ email });
//     if (!user) {
//       user = await User.create({
//         name,
//         email,
//         role: "user",
//         roleVersion: 0,
//         isGoogleUser: true,
//       });
//     }

//     // Generate tokens
//     const accessToken = generateAccessToken(
//       user._id,
//       user.role,
//       user.roleVersion
//     );

//     const refreshToken = generateRefreshToken(
//       user._id,
//       user.role,
//       user.roleVersion
//     );

//     const expiresAt = getRefreshExpiryDate();

//     const refreshHash = hashToken(refreshToken);

//     await RefreshToken.findOneAndUpdate(
//       { user: user._id },
//       {
//         tokenHash: refreshHash,
//         ip: req.ip,
//         userAgent: req.headers["user-agent"],
//         expiresAt,
//         revoked: false,
//         updatedAt: new Date(),
//       },
//       { upsert: true }
//     );

//     res.cookie("refreshToken", refreshToken, {
//       httpOnly: true,
//       secure: true,
//       sameSite: "none",
//       expires: expiresAt,
//       path: "/",
//     });

//     //  Redirect to frontend
//     return res.redirect(
//       `${webUrl}/login-success?accessToken=${accessToken}&role=${user.role}$userId=${user._id}$name=${user.name}`
//     );
//   } catch (err) {
//     console.error("Google Redirect Error:", err);
//     return res.redirect(`${webUrl}/login-failure`);
//   }
// };

// handle redirects after google login
export const googleRedirect = async (req, res) => {
  try {
    const code = req.query.code;

    if (!code) {
      return res.status(400).json({
        message: "Authorization code missing",
      });
    }

    const oauth2Client = new google.auth.OAuth2(
      process.env.CLIENT_ID,
      process.env.CLIENT_SECRET,
      process.env.REDIRECT_URI_login,
    );

    //exchange code for access token
    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);

    //fetch user info from google
    const oauth2 = google.oauth2({
      auth: oauth2Client,
      version: "v2",
    });

    const { data } = await oauth2.userinfo.get();
    const { email, name } = data;

    // check user

    let user = await User.findOne({ email });

    //  if(user){
    //   user.isGoogleUser = true;
    //   await user.save();
    //  }

    if (!user) {
      user = await User.create({
        name,
        email,
        role: "user",
        roleVersion: 0,
        isGoogleUser: true,
        isVerified: true,
        username: email?.split("@")[0],
      });
    }

    // access token & refresh token
    const accessToken = generateAccessToken(
      user._id,
      user.role,
      user.roleVersion,
    );

    const refreshToken = generateRefreshToken(
      user._id,
      user.role,
      user.roleVersion,
    );
    const expiresAt = getRefreshExpiryDate();

    const refreshHash = hashToken(refreshToken);
    const exisitingToken = await RefreshToken.findOne({ user: user._id });
    console.log("exisitingToken", exisitingToken);

    if (exisitingToken) {
      await RefreshToken.updateOne(
        { user: user._id },
        {
          $set: {
            tokenHash: refreshHash,
            ip: req.ip,
            userAgent: req.headers["user-agent"],
            expiresAt,
            revoked: false,
            updatedAt: new Date(),
          },
        },
      );
    } else {
      await RefreshToken.create({
        user: user._id,
        tokenHash: refreshHash,
        ip: req.ip,
        userAgent: req.headers["user-agent"],
        expiresAt,
        revoked: false,
      });
    }

    //     console.log("refreshToken", refreshToken)

    //  res.cookie("refreshToken", refreshToken, {
    //       httpOnly: true,
    //       secure: true,
    //       sameSite: "none",
    //       expires: expiresAt,
    //       path: "/",
    //     });

    return res.redirect(
      `${webUrl}/login-success?refreshToken=${refreshToken}&accessToken=${accessToken}&role=${user.role}&userId=${user._id}&name=${user.name}`,
    );
  } catch (error) {
    console.error("Google Redirect Error:", error);
    return res.redirect(`${webUrl}/login-failure`);
  }
};

export const loginSuccess = (req, res) => {
  const access = req.query.accessToken;
  const refresh = req.query.refreshToken;

  if (!access || !refresh) {
    return res.status(400).json({
      status: false,
      message: "Token missing",
    });
  }

  return res.json({
    status: true,
    message: "Google Login Successful",
    access,
  });
};

export const loginFailed = (req, res) => {
  return res.status(400).json({
    status: false,
    message: "Google Login Failed",
  });
};

// POST /auth/set-cookie
export const setAuthCookie = (req, res) => {
  const { refreshToken } = req.body;

  // res.cookie("refreshToken", refreshToken, {
  //   httpOnly: true,
  //   secure: true,
  //   sameSite: "none",
  //   path: "/",
  //   domain: ".analyticsdevout.vercel.app", // IMPORTANT
  // });

  const expiresAt = getRefreshExpiryDate();

  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    expires: expiresAt,
    path: "/",
  });

  return res.json({ success: true });
};

//login with otp
export const otpLoginController = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        status: false,
        message: "Email is Required",
      });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({
        status: false,
        message: "User not found",
      });
    }

    // generate otp
    const otpPlain = genNumericOTP(6);
    const otpHash = hashOTP(otpPlain);

    const expiresAt = new Date(Date.now() + config.Otpexpiremin * 60 * 1000);
    const deleteAt = new Date(Date.now() + config.OtpTTLmin * 60 * 1000);

    await OTP.create({
      target: email,
      // type: "login",
      otpHash,
      expiresAt,
      deleteAt,
    });

    // send otp email
    await sendOTPEmail({
      to: email,
      otp: otpPlain,
      ttlMinutes: config.Otpexpiremin,
    });

    return res.status(200).json({
      status: true,
      message: "OTp send Successfully",
    });
  } catch (err) {
    console.error("requestLoginOtp error:", err);
    return res.status(500).json({
      status: false,
      message: "Server error",
    });
  }
};

export const verifyLoginOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({
        status: false,
        message: "Email and OTp are required",
      });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({
        status: false,
        message: "User not found",
      });
    }

    const otpDocs = await OTP.findOne({
      target: email,
      // type: "login",
    }).sort({ createdAt: -1 });

    if (!otpDocs) {
      return res.status(400).json({
        status: false,
        message: "OTP not found or expired",
      });
    }

    if (otpDocs.expiresAt && otpDocs.expiresAt < new Date()) {
      return res.status(400).json({
        status: false,
        message: "OTP expired",
      });
    }

    const hashed = hashOTP(otp);

    // Compare OTP

    if (hashed !== otpDocs.otpHash) {
      otpDocs.attempts = (otpDocs.attempts || 0) + 1;
      await otpDocs.save();
      return res.status(400).json({
        error: "Invalid OTP",
      });
    }

    await OTP.deleteMany({ target: email });

    const accessToken = generateAccessToken(
      user._id,
      user.role,
      user.roleVersion,
    );
    const refreshPlain = generateRefreshToken(
      user._id,
      user.role,
      user.roleVersion,
    );

    const refreshHash = hashToken(refreshPlain);

    const expiresRefresh = getRefreshExpiryDate();
    const expiresAccess = getAccessExpiryDate();

    // Remove old refresh tokens (1 device policy, optional)
    await RefreshToken.deleteMany({ user: user._id });

    await RefreshToken.create({
      user: user._id,
      tokenHash: refreshHash,
      ip: req.ip,
      userAgent: req.headers["user-agent"],
      expiresRefresh,
    });

    // Set httpOnly cookie
    res.cookie("refreshToken", refreshPlain, {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      expires: expiresRefresh,
      path: "/",
    });

    return res.status(200).json({
      status: true,
      message: "Login successful",
      accessToken,
      expiresAccess,
      role: user.role,
      uid: user._id,
    });
  } catch (error) {
    console.error("verifyLoginOtp error:", error);
    return res.status(500).json({
      status: false,
      message: "Server error",
    });
  }
};
