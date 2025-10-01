const express = require("express");
const router = express.Router(); 
const User = require("../models/user");
const { auth, adminAuth } = require("../middleware/auth");


// Get all users (admin only)
router.get("/", auth, adminAuth, async (req, res) => {
    try {
        if (req.user.role !== "admin") {
            return res.status(403).send({ error: "Access denied. Admin only." });
        }
        const users = await User.find({});
        res.send(users);
    } catch (error) {
        res.status(500).send({ error: error.message });
    }
});

// Update user (admin only)
router.patch("/:id", auth, adminAuth, async (req, res) => {
    try {
        if (req.user.role !== "admin") {
            return res.status(403).send({ error: "Access denied. Admin only." });
        }
        const updates = Object.keys(req.body);
        const allowedUpdates = ["name", "email", "password", "role", "phoneNumber"];
        const isValidOperation = updates.every((update) => allowedUpdates.includes(update));

        if (!isValidOperation) {
            return res.status(400).send({ error: "Invalid updates!" });
        }

        const user = await User.findById(req.params.id);
        if (!user) {
            return res.status(404).send();
        }

        updates.forEach((update) => (user[update] = req.body[update]));
        await user.save();
        res.send(user);
    } catch (error) {
        res.status(400).send({ error: error.message });
    }
});

// Delete user (admin only)
router.delete("/:id", auth, adminAuth, async (req, res) => {
    try {
        if (req.user.role !== "admin") {
            return res.status(403).send({ error: "Access denied. Admin only." });
        }
        const user = await User.findByIdAndDelete(req.params.id);
        if (!user) {
            return res.status(404).send();
        }
        res.send({ message: "User deleted successfully" });
    } catch (error) {
        res.status(500).send({ error: error.message });
    }
});

module.exports = router;