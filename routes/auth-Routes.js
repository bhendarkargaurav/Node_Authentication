import express from "express";

import {
  registerUser,
  resendOTP,
  verifyOTPAndCompleteRegistration,
  loginController,
  refreshAccessToken,
  logoutUser,
  isLoggedIn,
  forgotPassword,
  resetPassword,
  adminCreateAccount,
  setAvatar,
  updateProfile,
  googleLogin,
  googleRedirect,
  loginSuccess,
  loginFailed,
  otpLoginController,
  verifyLoginOtp,
  setAuthCookie,
  // addCredits
} from "../controller/authController.js";

import {
  deleteUser,
  getAllUsers,
  manageRole,
  getUserDetails,
  changeUserType,
} from "../controller/manageRoleController.js";

import uploadAvatar from "../middleware/avatarmulter.js";
import { authenticate } from "../middleware/authaccess.js";
import { authorizeRoles } from "../middleware/authorizerole.js";

const router = express.Router();

router.post("/register", registerUser);
router.post("/resend-otp", resendOTP);
router.post("/complete-register", verifyOTPAndCompleteRegistration);
router.post("/login", loginController);
router.post("/refresh", refreshAccessToken);
router.get("/islogedin", isLoggedIn);

router.post("/logout", logoutUser);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);

//mangement-role

router.post(
  "/manage-role",
  authenticate,
  authorizeRoles("admin", "owner"),
  manageRole,
);

router.get(
  "/get-all-users",
  authenticate,
  authorizeRoles("admin", "owner"),
  getAllUsers,
);

router.delete(
  "/delete-user/:id",
  authenticate,
  authorizeRoles("owner"),
  deleteUser,
);

router.get(
  "/userDetails/:id",
  authenticate,
  authorizeRoles("admin", "owner"),
  getUserDetails,
);

router.patch(
  "/make-internal/:userId/:userTypequery",
  authenticate,
  authorizeRoles("admin", "owner"),
  changeUserType,
);

// admin/owner create accound
router.post(
  "/create-accound",
  authenticate,
  authorizeRoles("admin", "owner"),
  adminCreateAccount,
);

// router.post("/add-credits", authenticate, addCredits);
// will further add to profile

router.patch(
  "/updateavatar",
  authenticate,
  uploadAvatar.single("avatar"),
  setAvatar,
);
router.patch("/update-profile", authenticate, updateProfile);

router.get("/profile", authenticate, (req, res) => {
  let credits = req.user.credits;
  if (req.user.credits === Infinity) {
    credits = "Infinity";
  }
  res.status(200).json({
    status: true,
    message: "user profile fetched successfully",
    userdata: {
      uid: req.user._id,
      name: req.user.name,
      username: req.user.username,
      email: req.user.email,
      role: req.user.role,
      membershipType: req.user.membershipType,
      credit: credits,
      avatar: req.user.avatar.url || null,
      userType: req.user.userType,
    },
  });
});

// login using google
router.get("/google-login", googleLogin);
router.get("/google/redirect", googleRedirect);
router.get("/login-success", loginSuccess);
router.get("/login-failure", loginFailed);
router.post("/set-cookies", setAuthCookie);

//login with otp
router.post("/loginWith-otp", otpLoginController);
router.get("/verifylogin-otp", verifyLoginOtp);

export default router;
