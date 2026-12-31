const mongoose = require("mongoose");
const Album = require("../models/Album");
const Memory = require("../models/Memory");
const {withSignedImages} = require("./memoryController");

const active = (userId, extra = {}) => ({userId, deletedAt:null, hiddenAt:null, ...extra});
const validId = (id) => mongoose.isValidObjectId(id);
const pageParams = (query) => ({
  page:Math.max(1, Math.floor(Number(query.page) || 1)),
  limit:Math.min(30, Math.max(1, Math.floor(Number(query.limit) || 24)))
});
const nameParts = (value) => {
  const name = typeof value === "string" ? value.trim() : "";
  return name && name.length <= 80 ? {name, nameKey:name.toLocaleLowerCase("en")} : null;
};
const folderColor = (value = null) => {
  if(value === null){ return null; }
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : undefined;
};
const fail = (res, error) => {
  if(error.code === 11000){
    return res.status(409).json({message:"An album with that name already exists"});
  }
  return res.status(500).json({message:"Unable to update albums right now"});
};
const findAlbum = (userId, id) => validId(id) ? Album.findOne({_id:id, userId}) : null;
const imageCount = (memory) => memory?.images?.length || (memory?.image ? 1 : 0);
const belongsTo = (memory, id) => memory?.albumIds?.some((albumId)=>String(albumId) === String(id));
const coverFields = "title image images thumbnails albumIds date createdAt";
const hasPhoto = () => [
  {"images.0":mongoose.trusted({$gt:""})},
  {image:mongoose.trusted({$gt:""})}
];

// Legacy memories have only "image". On newer ones it mirrors the first photo.
const photoTotal = {
  $let:{
    vars:{photos:{$filter:{input:{$ifNull:["$images", []]}, as:"photo", cond:{$gt:["$$photo", ""]}}}},
    in:{$cond:[
      {$gt:[{$size:"$$photos"}, 0]},
      {$size:"$$photos"},
      {$cond:[{$gt:["$image", ""]}, 1, 0]}
    ]}
  }
};

async function summarizeAlbums(userId, albums) {
  if(!albums.length){
    return [];
  }
  const ids = albums.map((album)=>album._id);
  const coverIds = albums.map((album)=>album.coverMemoryId).filter(Boolean);
  const [counts, covers] = await Promise.all([
    Memory.aggregate([
      {$match:active(new mongoose.Types.ObjectId(userId), {albumIds:{$in:ids}})},
      {$project:{albumIds:1, photos:photoTotal}},
      {$unwind:"$albumIds"},
      {$match:{albumIds:{$in:ids}}},
      {$group:{_id:"$albumIds", count:{$sum:1}, imageCount:{$sum:"$photos"}}}
    ]),
    coverIds.length ? Memory.find(active(userId, {_id:mongoose.trusted({$in:coverIds})}))
      .select(coverFields).lean() : []
  ]);
  const countMap = new Map(counts.map((item)=>[String(item._id), item]));
  const coverMap = new Map(covers.map((item)=>[String(item._id), item]));
  return Promise.all(albums.map(async(album)=>{
    const {count = 0, imageCount:photos = 0} = countMap.get(String(album._id)) || {};
    let cover = photos ? coverMap.get(String(album.coverMemoryId)) : null;
    let index = album.coverImageIndex || 0;
    if(photos && (!belongsTo(cover, album._id) || !imageCount(cover) || index >= imageCount(cover))){
      cover = await Memory.findOne(active(userId, {
        albumIds:album._id,
        $or:hasPhoto()
      })).select(coverFields).sort({date:-1, _id:-1}).lean();
      index = 0;
    }
    return {
      _id:album._id, name:album.name, color:album.color ?? null, defaultColor:album.defaultColor ?? null,
      count, imageCount:photos,
      cover:cover ? await withSignedImages(cover) : null, coverImageIndex:index
    };
  }));
}

exports.list = async (req,res)=>{
  try{
    const {page, limit} = pageParams(req.query);
    const userId = req.user.userId;
    const choicesOnly = req.query.view === "choices";
    const filter = {userId};
    const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 80) : "";
    if(search){
      const literal = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll("\0", "\\x00");
      filter.name = new RegExp(literal, "i");
    }
    // nameKey is unique within a user's albums. Dates need a stable tie-break.
    const direction = req.query.sort === "oldest" ? 1 : -1;
    const sort = req.query.sort === "alphabetical" ? {nameKey:1} : {createdAt:direction, _id:direction};
    const [albums, total] = await Promise.all([
      Album.find(filter).select(choicesOnly ? "name color defaultColor" : "")
        .sort(sort).skip((page-1)*limit).limit(limit).lean(),
      Album.countDocuments(filter)
    ]);
    res.json({albums:choicesOnly ? albums : await summarizeAlbums(userId, albums), page, hasMore:page*limit < total});
  }catch(error){ fail(res,error); }
};

exports.create = async (req,res)=>{
  try{
    const parts = nameParts(req.body?.name);
    if(!parts){ return res.status(400).json({message:"Enter an album name of up to 80 characters"}); }
    const color = folderColor(req.body.color);
    const defaultColor = folderColor(req.body.defaultColor);
    if(color === undefined || defaultColor === undefined){
      return res.status(400).json({message:"Choose a valid folder color"});
    }
    const album = await Album.create({userId:req.user.userId, ...parts, color, defaultColor});
    res.status(201).json({album:{
      _id:album._id, name:album.name, color:album.color, defaultColor:album.defaultColor,
      count:0, imageCount:0, cover:null, coverImageIndex:0
    }});
  }catch(error){ fail(res,error); }
};

exports.get = async (req,res)=>{
  try{
    const album = await findAlbum(req.user.userId, req.params.id);
    if(!album){ return res.status(404).json({message:"Album not found"}); }
    const [summary] = await summarizeAlbums(req.user.userId, [album]);
    res.json({album:summary});
  }catch(error){ fail(res,error); }
};

exports.update = async (req,res)=>{
  try{
    const userId = req.user.userId;
    const album = await findAlbum(userId, req.params.id);
    if(!album){ return res.status(404).json({message:"Album not found"}); }
    if(req.body.name !== undefined){
      const parts = nameParts(req.body.name);
      if(!parts){ return res.status(400).json({message:"Enter an album name of up to 80 characters"}); }
      Object.assign(album, parts);
    }
    if(req.body.color !== undefined){
      const color = folderColor(req.body.color);
      if(color === undefined){ return res.status(400).json({message:"Choose a valid folder color"}); }
      album.color = color;
    }
    if(req.body.coverMemoryId !== undefined){
      const {coverMemoryId, coverImageIndex = 0} = req.body;
      const memory = validId(coverMemoryId) && await Memory.findOne(active(userId, {_id:coverMemoryId, albumIds:album._id}));
      if(!memory || !Number.isInteger(coverImageIndex) || coverImageIndex < 0 || coverImageIndex >= imageCount(memory)){
        return res.status(400).json({message:"Choose an image from this album"});
      }
      album.coverMemoryId = memory._id;
      album.coverImageIndex = coverImageIndex;
    }
    await album.save();
    const [summary] = await summarizeAlbums(userId, [album]);
    res.json({album:summary});
  }catch(error){ fail(res,error); }
};

exports.remove = async (req,res)=>{
  try{
    const userId = req.user.userId;
    const album = await findAlbum(userId, req.params.id);
    if(!album){ return res.status(404).json({message:"Album not found"}); }
    await Memory.updateMany({userId, albumIds:album._id}, {$pull:{albumIds:album._id}});
    await album.deleteOne();
    res.json({message:"Album deleted. Its memories remain on your timeline."});
  }catch(error){ fail(res,error); }
};

exports.memories = async (req,res)=>{
  try{
    const userId = req.user.userId;
    const album = await findAlbum(userId, req.params.id);
    if(!album){ return res.status(404).json({message:"Album not found"}); }
    const {page, limit} = pageParams(req.query);
    const query = active(userId, {albumIds:album._id});
    const [items, total] = await Promise.all([
      Memory.find(query).sort({date:-1, _id:-1}).skip((page-1)*limit).limit(limit).lean(),
      Memory.countDocuments(query)
    ]);
    res.json({memories:await Promise.all(items.map(withSignedImages)), page, hasMore:page*limit < total});
  }catch(error){ fail(res,error); }
};

exports.addMemories = async (req,res)=>{
  try{
    const userId = req.user.userId;
    const ids = req.body?.memoryIds;
    if(!Array.isArray(ids) || !ids.length || ids.length > 500 ||
      !ids.every(id=>typeof id === "string" && validId(id))){
      return res.status(400).json({message:"Choose between 1 and 500 valid memories."});
    }
    const album = await findAlbum(userId, req.params.id);
    if(!album){ return res.status(404).json({message:"Album not found"}); }

    const uniqueIds = [...new Set(ids.map(id=>id.toLowerCase()))];
    const filter = active(userId, {_id:mongoose.trusted({$in:uniqueIds})});
    const {matchedCount, modifiedCount} = await Memory.updateMany(filter, {$addToSet:{albumIds:album._id}});

    // Only look up individual IDs when a selection went stale between loading and saving.
    const members = {...filter, albumIds:album._id};
    const memoryIds = matchedCount === uniqueIds.length ? uniqueIds : await Memory.distinct("_id", members);
    if(!album.coverMemoryId && matchedCount){
      const cover = await Memory.findOne({...members, $or:hasPhoto()}).select("_id").sort({date:-1, _id:-1}).lean();
      if(cover){
        await Album.updateOne({_id:album._id, userId, coverMemoryId:null},
          {$set:{coverMemoryId:cover._id, coverImageIndex:0}});
      }
    }
    res.json({memoryIds, addedCount:modifiedCount});
  }catch(error){ fail(res,error); }
};

exports.assign = async (req,res)=>{
  try{
    const userId = req.user.userId;
    const album = await findAlbum(userId, req.params.id);
    if(!album || !validId(req.params.memoryId)){ return res.status(404).json({message:"Album or memory not found"}); }
    const memory = await Memory.findOneAndUpdate(
      active(userId, {_id:req.params.memoryId}),
      req.method === "PUT" ? {$addToSet:{albumIds:album._id}} : {$pull:{albumIds:album._id}},
      {new:true}
    );
    if(!memory){ return res.status(404).json({message:"Memory not found"}); }
    if(req.method === "PUT" && imageCount(memory)){
      await Album.updateOne({_id:album._id, userId, coverMemoryId:null}, {$set:{coverMemoryId:memory._id, coverImageIndex:0}});
    }else if(req.method === "DELETE"){
      await Album.updateOne({_id:album._id, userId, coverMemoryId:memory._id}, {$set:{coverMemoryId:null, coverImageIndex:0}});
    }
    res.json({albumIds:memory.albumIds});
  }catch(error){ fail(res,error); }
};
