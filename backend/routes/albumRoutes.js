const router = require("express").Router();
const authMiddleware = require("../middleware/authMiddleware");
const albums = require("../controllers/albumController");

router.use(authMiddleware);
router.get("/", albums.list);
router.post("/", albums.create);
router.get("/:id", albums.get);
router.patch("/:id", albums.update);
router.delete("/:id", albums.remove);
router.get("/:id/memories", albums.memories);
router.put("/:id/memories", albums.addMemories);
router.put("/:id/memories/:memoryId", albums.assign);
router.delete("/:id/memories/:memoryId", albums.assign);

module.exports = router;
