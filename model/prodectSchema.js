const mongoose = require('mongoose');

const prodectSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        uppercase: true
    },
    price: {
        type: String,
        required: true
    },
    category: {
        type: String,
        required: true,
        uppercase: true
    },
    image: {
        type: String
    },
    isDeleted: {
        type: Boolean,
        default: false,
        required: true
    }
});

const prodectModel = mongoose.models.Prodect || mongoose.model('Prodect', prodectSchema);

module.exports = { prodectSchema, prodectModel };
