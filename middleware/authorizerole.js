export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    try {
      if (!req.user) {
        return res
          .status(401)
          .json({ status: false, message: "User not authenticated" });
      }

      if (!allowedRoles.includes(req.user.role)) {
        return res.status(401).json({
          status: false,
          message: `Access denied. Only ${allowedRoles.join(" or ")} allowed.`,
        });
      }

      next();
    } catch (error) {
      res.status(500).json({ status: false, message: error.message });
    }
  };
};
