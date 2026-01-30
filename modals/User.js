import mongoose from "mongoose";

const UserSchema = new mongoose.Schema({
    tempId: {
        type: String,
        index: true
    },
    email: {
        type: String,
        unique: true,
        sparse: true
    },
    name: {
        type: String
    },
    username: {
        type: String
    },
    passwordHash: {
        type: String
    },
    avatar: {
        url: {
            type: String,
            default: "https://png.pngtree.com/png-vector/20250512/ourmid/pngtree-default-avatar-profile-icon-vector-png-image_16213769.png"
        },
        publicId: {
            type: String,
            default: null
        }
    },
    role: {
        type: String,
        enum: ['user', 'admin', 'owner'],
        default: 'user'
    },
    
    isVerified: {
        type: Boolean,
        default: false
    },
    roleVersion: {           // to manage roles
        type: Number, 
        default: 0 
    },

    userType: {
        type: String, enum: ["external", "internal"],
        default: "external"
    },
    credits: {
        type: Number,
        default: 100 
    }, 

    membershipType: {
      type: String,
      default: "free"
    },

    //  isPremium:{
    //     type:Boolean,
    //     default:false
    // },
    isGoogleUser: { 
        type: Boolean, 
        default: false 
    },

    premiumCount:{
        type:Number,
        default:1

    },


    createdAt: {
        type: Date,
        default: Date.now
    }
});

const User = mongoose.model("User", UserSchema);
export default User;