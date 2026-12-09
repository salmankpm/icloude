const express = require('express');
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const multer = require('multer');

const {
    getindex,
    adminlogin,
    usersignup,
    Adduser,
    userlogin,
    getuser,
    getdashboard,
    addProdect,
    prodectAdd,
    postadmin,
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
    addCategory,
    deleteCategory,
    getUserBlock,
    getUsers,
    blockUser,
    unblockUser
} = require('./controller/controller');

const { isLoggined, attachUser } = require('./middlewares/isLoggined');

dotenv.config();

const app = express();
app.set('trust proxy', 1);

async function connectDB() {
    if (mongoose.connection.readyState === 1) {
        return mongoose.connection;
    }
    if (!global._mongooseConnectPromise) {
        const dburl = process.env.DBurl;
        if (!dburl) {
            throw new Error('DBurl environment variable is not configured');
        }
        global._mongooseConnectPromise = mongoose
            .connect(dburl, { serverSelectionTimeoutMS: 10000 })
            .then((conn) => {
                console.log('mongoDB Connection Successful');
                return conn;
            })
            .catch((err) => {
                global._mongooseConnectPromise = null;
                throw err;
            });
    }
    return global._mongooseConnectPromise;
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, '/tmp');
    },
    filename: function (req, file, cb) {
        cb(null, file.fieldname + '-' + Date.now());
    }
});

const upload = multer({ storage });

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Fallback for images uploaded to /tmp during warm serverless execution
app.get('/image/:filename', (req, res, next) => {
    const safeName = path.basename(req.params.filename || '');
    const tmpPath = path.join('/tmp', safeName);
    if (safeName && fs.existsSync(tmpPath)) {
        return res.sendFile(tmpPath);
    }
    return next();
});

app.set('views', path.join(__dirname, 'view'));
app.set('view engine', 'ejs');

// Ensure MongoDB connection is ready before running DB-backed routes (critical for Vercel serverless)
app.use(async (req, res, next) => {
    try {
        await connectDB();
        return next();
    } catch (err) {
        console.error('Database Connection Error:', err);
        return res.status(500).send('Database connection failed. Please try again.');
    }
});

// Attach authenticated user from signed HTTP-only cookie
app.use(attachUser);

app.get('/', (req, res) => res.redirect('/index'));
app.get('/index', getindex);
app.get('/shop', (req, res) => res.redirect('/index#products'));

app.get('/admin/login', adminlogin);
app.post('/admin/login', postadmin);
app.get('/usersignup', usersignup);
app.post('/usersignup', Adduser);
app.get('/userlogin', userlogin);
app.post('/userlogin', getuser);
app.get('/logoutuser', logoutuser);

app.get('/dashboard', getdashboard);
app.get('/addProdect', addProdect);
app.post('/addProdect', upload.single('image'), prodectAdd);

app.get('/blockedusers', getUserBlock);
app.get('/admin/users', getUsers);
app.get('/admin/block-user', blockUser);
app.get('/admin/unblock-user', unblockUser);

app.post('/addCategory', addCategory);
app.get('/deleteCategory', deleteCategory);

app.get('/deleteProduct', deleteProdect);
app.get('/restoreProdect', restoreProdect);
app.get('/revertProdect', revertProdect);
app.get('/getedit', getedit);
app.post('/postedit', upload.single('image'), postedit);

app.get('/add-to-cart', isLoggined, getaddcart);
app.get('/buy-now', isLoggined, buyNow);
app.get('/increasecart', isLoggined, increasecart);
app.get('/decreasecart', isLoggined, decreasecart);
app.get('/deletecart', isLoggined, deletecart);
app.get('/getmaincart', isLoggined, getmaincart);

app.get('/placeorder', isLoggined, getCheckout);
app.post('/placeorder', isLoggined, postCheckout);
app.get('/checkout', isLoggined, getCheckout);
app.post('/checkout', isLoggined, postCheckout);
app.get('/orders', isLoggined, getOrders);

const PORT = process.env.PORT || 3000;

if (require.main === module && process.env.NODE_ENV !== 'production') {
    app.listen(PORT, () => console.log('Server started on port ' + PORT));
}

module.exports = app;
