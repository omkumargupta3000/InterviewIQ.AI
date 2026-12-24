import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
    name:{
        type:String,
        required:true
    },
    email:{
        type:String,
        unique:true,
        required:true
    },
    firebaseUid: {type:String,unique:true,sparse:true},
    ownerDemoGrantedAt: {type:Date},
    credits:{
        type:Number,
        default:100, min:0
    }

}, {timestamps:true})

const User = mongoose.model("User" , userSchema)

export default User