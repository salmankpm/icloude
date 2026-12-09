const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { cartModel } = require('../model/cartSchema');
const { prodectModel } = require('../model/prodectSchema');
const { registerModel } = require('../model/userschema');
const { categoryModel } = require('../model/categoryschema');
const { orderModel } = require('../model/orderSchema');
const { setAuthCookie, clearAuthCookie } = require('../middlewares/isLoggined');

function parsePrice(priceVal) {
    const num = Number(String(priceVal || '0').replace(/[^0-9.]/g, ''));
    return Number.isFinite(num) ? num : 0;
}

function getSafeRedirect(nextUrl, fallback = '/index') {
    if (typeof nextUrl === 'string' && nextUrl.startsWith('/') && !nextUrl.startsWith('//')) {
        return nextUrl;
    }
    return fallback;
}

function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function upsertCartItem(userId, prodectDetails) {
    const productId = String(prodectDetails._id);
    const existing = await cartModel.findOne({ userId, productId });
    if (existing) {
        existing.quantity = (existing.quantity || 1) + 1;
        await existing.save();
        return existing;
    }
    return cartModel.create({
        productId,
        name: prodectDetails.name,
        price: prodectDetails.price,
        category: prodectDetails.category,
        image: prodectDetails.image,
        quantity: 1,
        userId
    });
}

const getindex = async (req, res) => {
    try {
        const allProducts = await prodectModel.find({ isDeleted: false });
        const categories = [...new Set(allProducts.map((p) => p.category))];

        const selectedCategory = typeof req.query.category === 'string' ? req.query.category.trim() : '';
        const searchQuery = typeof req.query.search === 'string' ? req.query.search.trim() : '';

        const filter = { isDeleted: false };
        if (selectedCategory) {
            filter.category = new RegExp(`^${escapeRegex(selectedCategory)}$`, 'i');
        }
        if (searchQuery) {
            const searchRegex = new RegExp(escapeRegex(searchQuery), 'i');
            filter.$or = [{ name: searchRegex }, { category: searchRegex }];
        }

        const prodects = await prodectModel.find(filter);
        res.render('index', {
            prodects,
            categories,
            allCount: allProducts.length,
            selectedCategory,
            searchQuery
        });
    } catch (error) {
        console.error('Error loading index:', error);
        res.status(500).send('Unable to load products');
    }
};

const adminlogin = (req, res) => {
    res.render('adminlogin');
};

const postadmin = async (req, res) => {
    try {
        const { id = '', username = '', password = '' } = req.body;
        if (!password.trim() || !username.trim() || !id.trim()) {
            return res.status(400).send('All fields are required');
        }
        return res.redirect('/dashboard');
    } catch (error) {
        console.error('Admin login error:', error);
        return res.status(500).send('Admin login failed');
    }
};

const usersignup = (req, res) => {
    res.render('usersignup', {
        error: null,
        username: '',
        next: typeof req.query.next === 'string' ? req.query.next : ''
    });
};

const Adduser = async (req, res) => {
    const rawUsername = typeof req.body.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const confirmPassword = typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';
    const nextUrl = typeof req.body.next === 'string' ? req.body.next : '';

    try {
        if (!rawUsername || !password || !confirmPassword) {
            return res.status(400).render('usersignup', {
                error: 'All fields are required.',
                username: rawUsername,
                next: nextUrl
            });
        }

        if (password !== confirmPassword) {
            return res.status(400).render('usersignup', {
                error: 'Passwords do not match.',
                username: rawUsername,
                next: nextUrl
            });
        }

        const existingUser = await registerModel.findOne({ username: rawUsername });
        if (existingUser) {
            return res.status(409).render('usersignup', {
                error: 'Username already exists. Please sign in or choose another.',
                username: rawUsername,
                next: nextUrl
            });
        }

        const salt = await bcrypt.genSalt(10);
        const encriptpassword = await bcrypt.hash(password, salt);

        const newUser = await registerModel.create({
            username: rawUsername,
            password: encriptpassword
        });

        setAuthCookie(res, req, newUser);
        return res.redirect(getSafeRedirect(nextUrl, '/index'));
    } catch (error) {
        console.error('Signup error:', error);
        return res.status(500).render('usersignup', {
            error: 'Could not create account. Please try again.',
            username: rawUsername,
            next: nextUrl
        });
    }
};

const userlogin = (req, res) => {
    res.render('userlogin', {
        error: null,
        username: '',
        next: typeof req.query.next === 'string' ? req.query.next : ''
    });
};

const getuser = async (req, res) => {
    const rawUsername = typeof req.body.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const nextUrl = typeof req.body.next === 'string' ? req.body.next : '';

    try {
        if (!rawUsername || !password) {
            return res.status(400).render('userlogin', {
                error: 'All fields are required.',
                username: rawUsername,
                next: nextUrl
            });
        }

        const user = await registerModel.findOne({ username: rawUsername });
        if (!user) {
            return res.status(401).render('userlogin', {
                error: 'Invalid username or password.',
                username: rawUsername,
                next: nextUrl
            });
        }

        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            return res.status(401).render('userlogin', {
                error: 'Invalid username or password.',
                username: rawUsername,
                next: nextUrl
            });
        }

        if (user.isBlocked) {
            return res.status(403).render('userlogin', {
                error: 'Your account has been suspended. Please contact support.',
                username: rawUsername,
                next: nextUrl
            });
        }

        setAuthCookie(res, req, user);
        return res.redirect(getSafeRedirect(nextUrl, '/index'));
    } catch (error) {
        console.error('Login error:', error);
        return res.status(500).render('userlogin', {
            error: 'Login failed. Please try again.',
            username: rawUsername,
            next: nextUrl
        });
    }
};

const getdashboard = async (req, res) => {
    try {
        const prodects = await prodectModel.find({ isDeleted: false });
        const prodectCount = await prodectModel.countDocuments({ isDeleted: false });
        const totalUsers = await registerModel.countDocuments();
        const categories = await categoryModel.find({});
        const orders = await orderModel.find({}).select('totalAmount').lean();
        const totalRevenue = orders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

        res.render('dashboard', {
            prodects,
            prodectCount,
            totalUsers,
            categories,
            totalRevenue
        });
    } catch (error) {
        console.error('Dashboard error:', error);
        res.status(500).send('Server Error');
    }
};

const addProdect = async (req, res) => {
    try {
        const categories = await categoryModel.find({});
        res.render('addProdects', { categories });
    } catch (error) {
        console.error('Error loading add product page:', error);
        res.status(500).send('Unable to load add product page');
    }
};

const prodectAdd = async (req, res) => {
    try {
        const { name, price, category } = req.body;
        const file = req.file;

        if (!name || !price || !category || !file) {
            return res.status(400).send('All fields including product image are required');
        }

        await prodectModel.create({
            name,
            price,
            category,
            image: file.filename
        });

        return res.redirect('/addProdect');
    } catch (error) {
        console.error('Error adding product:', error);
        return res.status(500).send('Failed to add product');
    }
};

const addCategory = async (req, res) => {
    try {
        const { category } = req.body;
        if (!category || !category.trim()) {
            return res.redirect('/dashboard');
        }
        await categoryModel.create({ name: category.trim() });
        return res.redirect('/dashboard');
    } catch (err) {
        console.error('Add category error:', err);
        return res.redirect('/dashboard');
    }
};

const deleteCategory = async (req, res) => {
    try {
        const { id } = req.query;
        if (id && mongoose.Types.ObjectId.isValid(id)) {
            await categoryModel.deleteOne({ _id: id });
        }
        return res.redirect('/dashboard');
    } catch (error) {
        console.error('Delete category error:', error);
        return res.redirect('/dashboard');
    }
};

const deleteProdect = async (req, res) => {
    try {
        const { prodectId } = req.query;
        if (prodectId && mongoose.Types.ObjectId.isValid(prodectId)) {
            await prodectModel.updateOne({ _id: prodectId }, { $set: { isDeleted: true } });
        }
        return res.redirect('/dashboard');
    } catch (error) {
        console.error('Error deleting product:', error);
        return res.status(500).send('Error deleting product');
    }
};

const restoreProdect = async (req, res) => {
    try {
        const archived = await prodectModel.find({ isDeleted: true });
        return res.render('deleted', { prodects: archived });
    } catch (error) {
        console.error('Error loading archived products:', error);
        return res.status(500).send('Unable to load archived products');
    }
};

const revertProdect = async (req, res) => {
    try {
        const { prodectId } = req.query;
        if (prodectId && mongoose.Types.ObjectId.isValid(prodectId)) {
            await prodectModel.updateOne({ _id: prodectId }, { $set: { isDeleted: false } });
        }
        return res.redirect('/dashboard');
    } catch (error) {
        console.error('Error restoring product:', error);
        return res.status(500).send('Error restoring product');
    }
};

const getedit = async (req, res) => {
    try {
        const { prodectId } = req.query;
        if (!prodectId || !mongoose.Types.ObjectId.isValid(prodectId)) {
            return res.redirect('/dashboard');
        }
        const prodectDetails = await prodectModel.findOne({ _id: prodectId });
        if (!prodectDetails) {
            return res.redirect('/dashboard');
        }
        return res.render('edit', { file: prodectDetails.image || '', prodectDetails });
    } catch (error) {
        console.error('Error loading edit product:', error);
        return res.status(500).send('Unable to load edit page');
    }
};

const postedit = async (req, res) => {
    try {
        const { name, price, category } = req.body;
        const { prodectId } = req.query;
        if (!prodectId || !mongoose.Types.ObjectId.isValid(prodectId)) {
            return res.redirect('/dashboard');
        }

        const updateData = { name, price, category };
        if (req.file) {
            updateData.image = req.file.filename;
        }

        await prodectModel.updateOne({ _id: prodectId }, { $set: updateData });
        return res.redirect('/dashboard');
    } catch (error) {
        console.error('Error editing product:', error);
        return res.status(500).send('Edit failed');
    }
};

const getaddcart = async (req, res) => {
    try {
        const { prodectId } = req.query;
        if (!prodectId || !mongoose.Types.ObjectId.isValid(prodectId)) {
            return res.redirect('/getmaincart');
        }

        const prodectDetails = await prodectModel.findOne({ _id: prodectId, isDeleted: false });
        if (!prodectDetails) {
            return res.redirect('/index');
        }

        await upsertCartItem(req.user._id, prodectDetails);
        return res.redirect('/getmaincart');
    } catch (error) {
        console.error('Error adding to cart:', error);
        return res.status(500).send('Could not add product to cart');
    }
};

const buyNow = async (req, res) => {
    try {
        const { prodectId } = req.query;
        if (!prodectId || !mongoose.Types.ObjectId.isValid(prodectId)) {
            return res.redirect('/index');
        }

        const prodectDetails = await prodectModel.findOne({ _id: prodectId, isDeleted: false });
        if (!prodectDetails) {
            return res.redirect('/index');
        }

        const cartItem = await upsertCartItem(req.user._id, prodectDetails);
        return res.redirect(`/checkout?itemId=${cartItem._id}`);
    } catch (error) {
        console.error('Buy now error:', error);
        return res.status(500).send('Could not start checkout');
    }
};

const increasecart = async (req, res) => {
    try {
        const { prodectId } = req.query;
        if (prodectId && mongoose.Types.ObjectId.isValid(prodectId)) {
            await cartModel.updateOne(
                { _id: prodectId, userId: req.user._id },
                { $inc: { quantity: 1 } }
            );
        }
        return res.redirect('/getmaincart');
    } catch (error) {
        console.error('Error increasing quantity:', error);
        return res.redirect('/getmaincart');
    }
};

const decreasecart = async (req, res) => {
    try {
        const { prodectId } = req.query;
        if (prodectId && mongoose.Types.ObjectId.isValid(prodectId)) {
            const item = await cartModel.findOne({ _id: prodectId, userId: req.user._id });
            if (item) {
                if ((item.quantity || 1) > 1) {
                    item.quantity -= 1;
                    await item.save();
                } else {
                    await cartModel.deleteOne({ _id: prodectId, userId: req.user._id });
                }
            }
        }
        return res.redirect('/getmaincart');
    } catch (error) {
        console.error('Error decreasing quantity:', error);
        return res.redirect('/getmaincart');
    }
};

const deletecart = async (req, res) => {
    try {
        const { prodectId } = req.query;
        if (prodectId && mongoose.Types.ObjectId.isValid(prodectId)) {
            await cartModel.deleteOne({ _id: prodectId, userId: req.user._id });
        }
        return res.redirect('/getmaincart');
    } catch (error) {
        console.error('Error deleting cart item:', error);
        return res.status(500).send('Error deleting product from cart');
    }
};

const getmaincart = async (req, res) => {
    try {
        const prodectDetails = await cartModel.find({ userId: req.user._id });
        return res.render('cartpage', { prodectDetails });
    } catch (error) {
        console.error('Error loading cart:', error);
        return res.status(500).send('Unable to load cart');
    }
};

const getCheckout = async (req, res) => {
    try {
        const targetId = req.query.itemId || req.query.prodectId || '';
        let items = [];

        if (targetId && mongoose.Types.ObjectId.isValid(targetId)) {
            const single = await cartModel.findOne({ _id: targetId, userId: req.user._id });
            if (single) items = [single];
        } else {
            items = await cartModel.find({ userId: req.user._id });
        }

        if (items.length === 0) {
            return res.redirect('/getmaincart');
        }

        const subtotal = items.reduce(
            (sum, item) => sum + parsePrice(item.price) * (item.quantity || 1),
            0
        );

        return res.render('checkout', {
            items,
            subtotal,
            itemId: targetId && items.length === 1 ? String(items[0]._id) : '',
            error: null
        });
    } catch (error) {
        console.error('Error loading checkout:', error);
        return res.status(500).send('Unable to load checkout');
    }
};

const postCheckout = async (req, res) => {
    try {
        const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
        const phone = typeof req.body.phone === 'string' ? req.body.phone.trim() : '';
        const address = typeof req.body.address === 'string' ? req.body.address.trim() : '';
        const city = typeof req.body.city === 'string' ? req.body.city.trim() : '';
        const pincode = typeof req.body.pincode === 'string' ? req.body.pincode.trim() : '';
        const paymentMethod = typeof req.body.paymentMethod === 'string' ? req.body.paymentMethod.trim() : 'COD';
        const itemId = typeof req.body.itemId === 'string' ? req.body.itemId.trim() : '';

        let cartItems = [];
        if (itemId && mongoose.Types.ObjectId.isValid(itemId)) {
            const single = await cartModel.findOne({ _id: itemId, userId: req.user._id });
            if (single) cartItems = [single];
        } else {
            cartItems = await cartModel.find({ userId: req.user._id });
        }

        if (cartItems.length === 0) {
            return res.redirect('/getmaincart');
        }

        const subtotal = cartItems.reduce(
            (sum, item) => sum + parsePrice(item.price) * (item.quantity || 1),
            0
        );

        if (!fullName || !phone || !address || !city || !pincode) {
            return res.status(400).render('checkout', {
                items: cartItems,
                subtotal,
                itemId,
                error: 'Please fill in all shipping address fields.'
            });
        }

        const orderItems = cartItems.map((item) => ({
            productId: item.productId || String(item._id),
            name: item.name,
            price: parsePrice(item.price),
            category: item.category || '',
            image: item.image || '',
            quantity: item.quantity || 1
        }));

        await orderModel.create({
            userId: req.user._id,
            username: req.user.username,
            items: orderItems,
            totalAmount: subtotal,
            shippingAddress: { fullName, phone, address, city, pincode },
            paymentMethod: paymentMethod || 'COD',
            status: 'Placed'
        });

        if (itemId && mongoose.Types.ObjectId.isValid(itemId)) {
            await cartModel.deleteOne({ _id: itemId, userId: req.user._id });
        } else {
            await cartModel.deleteMany({ userId: req.user._id });
        }

        return res.redirect('/orders?placed=1');
    } catch (error) {
        console.error('Order placement error:', error);
        return res.status(500).send('Unable to place order');
    }
};

const getOrders = async (req, res) => {
    try {
        const orders = await orderModel.find({ userId: req.user._id }).sort({ createdAt: -1 });
        return res.render('orders', {
            orders,
            placed: req.query.placed === '1'
        });
    } catch (error) {
        console.error('Error fetching orders:', error);
        return res.status(500).send('Unable to load orders');
    }
};

const logoutuser = (req, res) => {
    clearAuthCookie(res);
    return res.redirect('/index');
};

const getUserBlock = async (req, res) => {
    try {
        const users = await registerModel.find();
        return res.render('userblock', { users });
    } catch (error) {
        console.error('Error getting users:', error);
        return res.status(500).send('Unable to load users');
    }
};

const getUsers = async (req, res) => {
    try {
        const users = await registerModel.find();
        return res.render('userblock', { users });
    } catch (error) {
        console.error('Error getting users:', error);
        return res.status(500).send('Unable to load users');
    }
};

const blockUser = async (req, res) => {
    try {
        const { userId } = req.query;
        if (userId && mongoose.Types.ObjectId.isValid(userId)) {
            await registerModel.updateOne({ _id: userId }, { $set: { isBlocked: true } });
        }
        return res.redirect('/blockedusers');
    } catch (error) {
        console.error('Block error:', error);
        return res.status(500).send('Unable to block user');
    }
};

const unblockUser = async (req, res) => {
    try {
        const { userId } = req.query;
        if (userId && mongoose.Types.ObjectId.isValid(userId)) {
            await registerModel.updateOne({ _id: userId }, { $set: { isBlocked: false } });
        }
        return res.redirect('/blockedusers');
    } catch (error) {
        console.error('Unblock error:', error);
        return res.status(500).send('Unable to unblock user');
    }
};

module.exports = {
    getindex,
    adminlogin,
    postadmin,
    usersignup,
    Adduser,
    userlogin,
    getuser,
    getdashboard,
    addProdect,
    prodectAdd,
    addCategory,
    deleteCategory,
    deleteProdect,
    restoreProdect,
    revertProdect,
    getedit,
    postedit,
    getaddcart,
    buyNow,
    increasecart,
    decreasecart,
    deletecart,
    getmaincart,
    getCheckout,
    postCheckout,
    getOrders,
    logoutuser,
    getUserBlock,
    getUsers,
    blockUser,
    unblockUser
};
