import jwt from "jsonwebtoken";

export const verifyToken = (token, secretKey) => {  
  try {
    const decoded = jwt.verify(token, secretKey);
    console.log(" Token is valid:", decoded);
    return decoded;
  } catch (err) {
    console.error("Invalid or expired token:", err.message);
    if (err.message === "jwt expired") {
      console.log("⚠️  token expired");
    } else if (err.message === "invalid signature") {
      console.log("⚠️ Secret key mismatch");
    } else {
      console.log("⚠️ Some other issue with token");
    }
    return null;
  }
}
