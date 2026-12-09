const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
    userId: {
        type: String,
        required: true
    },
    username: {
        type: String,
        default: ''
    },
    items: [
        {
            productId: { type: String },
            name: { type: String, required: true },
            price: { type: Number, required: true },
            category: { type: String, default: '' },
            image: { type: String, default: '' },
            quantity: { type: Number, default: 1, min: 1 }
        }
    ],
    totalAmount: {
        type: Number,
        required: true
    },
    shippingAddress: {
        fullName: { type: String, required: true, trim: true },
        phone: { type: String, required: true, trim: true },
        address: { type: String, required: true, trim: true },
        city: { type: String, required: true, trim: true },
        pincode: { type: String, required: true, trim: true }
    },
    paymentMethod: {
        type: String,
        default: 'COD'
    },
    status: {
        type: String,
        default: 'Placed'
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

const orderModel = mongoose.models.Order || mongoose.model('Order', orderSchema);

module.exports = { orderSchema, orderModel };
