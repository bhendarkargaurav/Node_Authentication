import mongoose from "mongoose";

const OTPSchema = new mongoose.Schema({
    target: {
        type: String,
        index: true
    },
    type: {
        type: String,
        enum: ['register', 'reset'], 
        default: 'register'
    },
    otpHash: String,
    tempId: String,
    createdAt: {
        type: Date,
        default: Date.now
    },
    expiresAt: Date,
    deleteAt: {      
    type: Date,
    index: { expires: 0 }
  },
    attempts: {
        type: Number,
        default: 0
    },
    resendCount: {
        type: Number,
        default: 0
    },
   
});

// OTPSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const OTP = mongoose.model("OTP", OTPSchema);
export default OTP;