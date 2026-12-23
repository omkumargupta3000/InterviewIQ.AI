import mongoose from "mongoose";

const questionsSchema = new mongoose.Schema({
     question: String,
  difficulty: String,
  timeLimit: Number,
  answer: String,
  rubric: {type:mongoose.Schema.Types.Mixed}, // server-generated before scoring
  grading: {type:mongoose.Schema.Types.Mixed}, // validated evidence and marks
  feedback: String,
  score: { type: Number, default: 0,min:0,max:10 },
  confidence: { type: Number, default: 0,min:0,max:10 },
communication: { type: Number, default: 0,min:0,max:10 },
correctness: { type: Number, default: 0,min:0,max:10 },
})


const interviewSchema = new mongoose.Schema({
    userId:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User",
        required:true
    },
    role:{
        type:String,
        required:true
    },
    experience:{
        type:String,
        required:true
    },
    mode:{
        type:String,
        enum:["HR" ,"Technical"],
        required:true
    },
    resumeText:{
     type:String
    },
    questions:[questionsSchema],

    finalScore: { type: Number, default: 0,min:0,max:10 },

    status: {
      type: String,
      enum: ["Incompleted", "completed"],
      default: "Incompleted",
    }
},{timestamps:true})

interviewSchema.index({userId:1,createdAt:-1});
const Interview = mongoose.model("Interview" , interviewSchema)


export default Interview