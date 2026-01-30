import { verifyToken } from "../utils/authutils/verifyToken.js";
import User from "../modals/User.js";

export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        status: false,
        message: "Access token missing",
      });
    }

    const accessToken = authHeader.split(" ")[1];
    console.log("accessToken-from-auth", accessToken);
    const decoded = verifyToken(accessToken, process.env.ACCESS_SECRET);
    console.log("decoded-from-auth", decoded);
    if (!decoded) {
      return res
        .status(401)
        .json({ status: false, message: "Invalid token , please login again" });
    }
    const userId = decoded.sub;

    const loggedInUser = await User.findById(userId).select("-passwordHash");

    if (!loggedInUser) {
      return res.status(404).json({ status: false, message: "User not found" });
    }
    req.user = loggedInUser;
    next();
  } catch (error) {
    console.error("Auth error:", error.message);
    res.status(500).json({
      status: false,
      message: error.message,
    });
  }
};
