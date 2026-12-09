const mongoose = require('mongoose');

const adminSchema = new mongoose.Schema({
    id: { type: String },
    username: { type: String, required: true },
    email: { type: String, required: true },
    password: { type: String, required: true }
});

const adminSchemaModels = mongoose.models.adminCollection || mongoose.model('adminCollection', adminSchema);

module.exports = { adminSchemaModels };
