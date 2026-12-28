const mongoose = require("mongoose");

const RESERVED_MEMORY_TITLE = "app/hide-image/";

const memorySchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  title: {
    type: String,
    required: true,
    validate: {
      validator(value){
        return String(value || "").trim().toLowerCase() !== RESERVED_MEMORY_TITLE;
      },
      message: "title invalid. choose another title."
    }
  },

  description: {
    type: String,
    default: ""
  },

  date: {
    type: Date,
    required: true
  },

  image: {
    type: String
  },

  images: {
    type: [String],
    default: []
  },

  thumbnails: {
    type: [String],
    default: []
  },

  albumIds:{
    type:[mongoose.Schema.Types.ObjectId],
    ref:"Album",
    default:[]
  },

  category: {
    type: String,
    default: "Personal"
  },

  reminderDate: {
    type: Date
  },


  favorite: {
    type: Boolean,
    default: false
  },

  pinned: {
    type: Boolean
  },

  publicToken: {
    type: String
  },

  publicShareExpiresAt:{
    type:Date,
    default:null
  },

  publicShareRevokedAt:{
    type:Date,
    default:null
  },

  deletedAt: {
    type: Date,
    default: null
  },

  trashExpiresAt: {
    type: Date,
    default: null
  },

  hiddenAt: {
    type: Date,
    default: null
  },

  createdAt: {
    type: Date,
    default: Date.now
  }
});

memorySchema.index({userId:1, date:-1});
memorySchema.index({userId:1, deletedAt:1, hiddenAt:1, pinned:-1, date:-1, _id:-1});
memorySchema.index({userId:1, deletedAt:1, hiddenAt:1, pinned:-1, date:1, _id:1});
memorySchema.index(
  {userId:1, deletedAt:1, hiddenAt:1, pinned:-1, title:1, _id:1},
  {collation:{locale:"en", strength:2, numericOrdering:true}}
);
memorySchema.index({userId:1, category:1, date:-1});
memorySchema.index({userId:1, albumIds:1, deletedAt:1, hiddenAt:1, date:-1});
memorySchema.index({userId:1, favorite:1, date:-1});
memorySchema.index({userId:1, deletedAt:1, trashExpiresAt:1});
memorySchema.index({userId:1, hiddenAt:1, date:-1});
memorySchema.index({userId:1, deletedAt:1, hiddenAt:1, reminderDate:1});
memorySchema.index({publicToken:1}, {sparse:true});
memorySchema.index({publicToken:1, publicShareExpiresAt:1}, {sparse:true});

module.exports = mongoose.model("Memory",memorySchema);
