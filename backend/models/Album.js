const mongoose = require("mongoose");

const albumSchema = new mongoose.Schema({
  userId:{type:mongoose.Schema.Types.ObjectId, ref:"User", required:true},
  name:{type:String, required:true, trim:true, maxlength:80},
  nameKey:{type:String, required:true},
  color:{type:String, default:null, match:/^#[0-9a-f]{6}$/i},
  defaultColor:{type:String, default:null, match:/^#[0-9a-f]{6}$/i},
  coverMemoryId:{type:mongoose.Schema.Types.ObjectId, ref:"Memory", default:null},
  coverImageIndex:{type:Number, default:0, min:0},
  createdAt:{type:Date, default:Date.now}
});

albumSchema.index({userId:1, nameKey:1}, {unique:true});
albumSchema.index({userId:1, createdAt:-1, _id:-1});
module.exports = mongoose.model("Album", albumSchema);
