export const validateRegisterInput = ({ email, name, password }) => {
  const errors = [];
  if (!email) errors.push("email is required");
  else {
    const emailformate = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailformate.test(email)) errors.push("invalid email");
  }
  // if (!password || password.length < 5) errors.push('password must be at least 6 chars');
  if (!password) {
    errors.push("Password is required");
  } else {
    if (password.length < 8) {
      errors.push("Password must be at least 8 characters long");
    }
    if (!password.includes("@")) {
      errors.push("Password must contain '@'");
    }
  }
  if (!name || name.trim().length < 1) {
    errors.push("name is required");
  }

  return {
    ok: errors.length === 0,
    errors,
  };
};

export const validateOtp = (email, otp, tempId) => {
  if (!email || !otp || !tempId) {
    throw new Error("missing fields");
  }
};

export const validateRestPasswordInput = (newPassword) => {
  const errors = [];

  if (!newPassword) {
    errors.push("Password is required");
  } else {
    if (newPassword.length < 8) {
      errors.push("Password must be at least 8 characters long");
    }
    if (!newPassword.includes("@")) {
      errors.push("Password must contain '@'");
    }
  }
  return {
    ok: errors.length === 0,
    errors,
  };
};
