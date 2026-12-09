const mongoose = require('mongoose');

const cartItemSchema = new mongoose.Schema({
    productId: {
        type: String
    },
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
    quantity: {
        type: Number,
        default: 1,
        min: 1
    },
    userId: {
        type: String,
        required: true
    },
    isDeleted: {
        type: Boolean,
        default: false,
        required: true
    }
});

const cartModel = mongoose.models.cart || mongoose.model('cart', cartItemSchema);

module.exports = { prodectSchema: cartItemSchema, cartModel };
