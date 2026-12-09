const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    username: {
        type: String,
        required: true,
        trim: true
    },
    password: {
        type: String,
        required: true
    },
    isBlocked: {
        type: Boolean,
        default: false
    }
});

const registerModel = mongoose.models.userregister || mongoose.model('userregister', userSchema);

module.exports = { userSchema, registerModel };
