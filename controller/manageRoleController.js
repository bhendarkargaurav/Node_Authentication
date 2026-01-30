import {
  generateAccessToken,
  generateRefreshToken,
  hashToken,
  getRefreshExpiryDate,
} from "../utils/authutils/crypto.js";

import RefreshToken from "../modals/RefreshToken.js";
import User from "../modals/User.js";


export const manageRole = async (req, res) => {
  try {
    const roleAssigned = req.body.role;
    const userId = req.body.userId;

    if (!roleAssigned) {
      throw new Error("Role is required");
    }
    if (!["admin", "user"].includes(roleAssigned)) {
      throw new Error("Invalid role");
    }

    // First fetch user to get roleVersion
    const user = await User.findById(userId);
    if (!user) throw new Error("User not found");

    // Increment roleVersion whenever role changes
    // user.role = roleAssigned;
    // user.roleVersion = (user.roleVersion || 0) + 1;

    //extra restriction
    if (user.userType === "external" && roleAssigned === "admin") {
      return res
        .status(404)
        .json({ message: "not allowed , admin can't be external" });
    }

    if (roleAssigned === "admin") {
      // Increment roleVersion whenever role changes
      user.role = roleAssigned;
      user.roleVersion = (user.roleVersion || 0) + 1;
      user.userType = "internal";
    }

    if (roleAssigned === "user") {
      // Increment roleVersion whenever role changes
      user.role = roleAssigned;
      user.roleVersion = (user.roleVersion || 0) + 1;
    }

    await user.save();

    //  Clear all previous refresh tokens
    await RefreshToken.deleteMany({ user: userId });

    // Generate new tokens with roleVersion included
    const refreshToken = generateRefreshToken(
      userId,
      roleAssigned,
      user.roleVersion,
    );
    const hashRefreshToken = hashToken(refreshToken);
    const expiresRefresh = getRefreshExpiryDate();

    const accessToken = generateAccessToken(
      userId,
      roleAssigned,
      user.roleVersion,
    );

    // Store new refresh token in DB
    await RefreshToken.create({
      user: userId,
      tokenHash: hashRefreshToken,
      ip: req.ip,
      userAgent: req.headers["user-agent"],
      expiresRefresh,
    });

    return res.status(200).json({
      status: true,
      message: "Role updated successfully",
      accessToken,
      expiresIn: process.env.ACCESS_EXPIRES_IN || "15m",
      updatedRole: roleAssigned,
      roleVersion: user.roleVersion,
    });
  } catch (error) {
    return res.status(500).json({
      status: false,
      message: error.message,
    });
  }
};

export const getAllUsers = async (req, res) => {
  try {
    const users = await User.find().sort({ createdAt: -1 }); // fetch all users from DB

    const usersList = users.filter((user) => user.role !== "owner");
    console.log("userList", usersList);
    res.status(200).json({
      success: true,
      count: usersList?.length,
      data: usersList.map((item) => {
        const { id, email, name, role, isVerified, avatar, userType } = item;
        return {
          id,
          email,
          name,
          role,
          isVerified,
          userType,
        };
      }),
    });
  } catch (error) {
    console.error("Error fetching users:", error);
    res.status(500).json({
      success: false,
      message: "Server error while fetching users",
    });
  }
};



export const getUserDetails = async (req, res) => {
  try {
    const { id } = req.params;

    // Fetch user (excluding password)
    const user = await User.findById(id).select("-passwordHash");
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // 2Fetch most recent payment (only selected fields)
    const prevPaymentHistory = await Payment.find({ userId: id })
      .sort({ createdAt: -1 })
      .select("amount method status createdAt")
      .lean();

    const userloginInDevice = await RefreshToken.findOne({ user: id })
      .select("userAgent revoked")
      .lean();

    // Response structure
    return res.status(200).json({
      success: true,
      message: "User details fetched successfully",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        profileImage: user.avatar?.url || null,
        userType: user.userType,
        credits: user.credits,
        membership: user.membershipType,
        isVerified: user.isVerified,
        joinedAt: user.createdAt,
      },
      payment: prevPaymentHistory
        ? {
            paymenthistory: prevPaymentHistory,
          }
        : {
            paymenthistory: [],
          },
      Device: userloginInDevice
        ? {
            userusingDevice: userloginInDevice,
          }
        : {
            userusingDevice: [],
          },
    });
  } catch (error) {
    console.error("Error fetching user details:", error);
    res.status(500).json({
      success: false,
      message: "Server error while fetching user details",
      error: error.message,
    });
  }
};

export const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    if (!id) {
      throw new Error("id is required");
    }

    // check if user exists
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (user.role === "owner") {
      return res.status(404).json({
        success: false,
        message: "not allow",
      });
    }

    await User.findByIdAndDelete(id);

    res.status(200).json({
      success: true,
      message: "User deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting user:", error);
    res.status(500).json({
      success: false,
      message: "Server error while deleting user",
    });
  }
};

// export const makeUserInternal = async (req, res) => {
//   try {
//     const { userId } = req.params;

//     const user = await User.findById(userId);
//     if (!user) return res.status(404).json({ message: "User not found" });

//     user.role = "internal";
//     user.credits = Infinity; // unlimited credits
//     await user.save();

//     res.json({ message: "User converted to internal successfully" });
//   } catch (err) {
//     console.error(err);
//     res.status(500).json({ message: "Server error" });
//   }
// };

export const changeUserType = async (req, res) => {
  try {
    const { userId, userTypequery } = req.params;

    if (!userId) {
      throw new Error("id is required");
    }

    if (!userTypequery) {
      throw new Error("userType is required");
    }

    if (!["internal", "external"].includes(userTypequery)) {
      throw new Error("Invalid userType");
    }

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    //extra restriction

    if (user.role === "admin" && userTypequery === "external") {
      return res
        .status(404)
        .json({ message: "not allowed,admin can't be external" });
    }

    if (userTypequery === "internal") {
      user.credits = Infinity;
      user.userType = "internal";
    }

    if (userTypequery === "external") {
      user.credits = 100;
      user.userType = "external";
    }

    await user.save();

    res.json({ message: "User converted   successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
};
