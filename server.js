require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
const session = require("express-session");
const MongoStore = require("connect-mongo");
const passport = require("passport");
const LocalStrategy = require("passport-local").Strategy;
const flash = require("connect-flash");
const methodOverride = require("method-override");
const bcrypt = require("bcryptjs");

const User = require("./models/User");
const Vaccine = require("./models/Vaccine");

const app = express();


// MongoDB Connection

mongoose
  .connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/vaccination-db", {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  })
  .then(() => console.log(" MongoDB Connected"))
  .catch((err) => console.log(" MongoDB Connection Error:", err));


//  View Engine Setup
// =========================
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// =========================
//  Middlewares
// =========================
app.use(express.static(path.join(__dirname, "public")));
// Serve images placed in views/photo at the URL path /photo so templates can reference
// them without moving image files into the public folder.
app.use('/photo', express.static(path.join(__dirname, 'views', 'photo')));
app.use(express.urlencoded({ extended: true }));
app.use(methodOverride("_method"));
app.use(express.json());

app.use(
  session({
    secret: process.env.SESSION_SECRET || "secret",
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      mongoUrl: process.env.MONGO_URI || "mongodb://127.0.0.1:27017/vaccination-db",
    }),
  })
);

app.use(flash());

// Load global counts for footer (vaccines, appointments) into res.locals
const Appointment = require('./models/Appointment');
app.use(async (req, res, next) => {
  try {
    const [vcount, acount] = await Promise.all([
      Vaccine.countDocuments(),
      Appointment.countDocuments(),
    ]);
    res.locals.totalVaccines = vcount;
    res.locals.totalAppointments = acount;
  } catch (err) {
    res.locals.totalVaccines = undefined;
    res.locals.totalAppointments = undefined;
  }
  next();
});

// =========================
//  Passport Setup
// =========================
app.use(passport.initialize());
app.use(passport.session());

passport.use(
  new LocalStrategy({ usernameField: "email" }, async (email, password, done) => {
    try {
      const user = await User.findOne({ email: email.toLowerCase() });
      if (!user) return done(null, false, { message: "Incorrect email." });

      const match = await bcrypt.compare(password, user.password);
      if (!match) return done(null, false, { message: "Incorrect password." });

      return done(null, user);
    } catch (err) {
      return done(err);
    }
  })
);

passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id);
    done(null, user);
  } catch (err) {
    done(err);
  }
});

// =========================
//  Flash Message Setup
// =========================
app.use((req, res, next) => {
  res.locals.user = req.user;
  res.locals.currentUser = req.user;
  res.locals.error = req.flash("error");
  res.locals.success = req.flash("success");
  next();
});

// =========================
//  Public Pages
// =========================
app.get("/", (req, res) => {
  res.render("index", { title: "Home" });
});

app.get("/login", (req, res) => {
  res.render("login", { title: "Login" });
});

app.get("/register", (req, res) => {
  res.render("register", { title: "Register" });
});

app.get("/vaccine_history", (req, res) => {
  // Query the Vaccine model and pass the results to the template as `vaccines`.
  // This prevents the EJS ReferenceError when the partial expects `vaccines`.
  Vaccine.find({})
    .then((vaccines) => {
      res.render("vaccine_history", { vaccines });
    })
    .catch((err) => {
      console.error("Error fetching vaccines:", err);
      req.flash('error', 'Unable to load vaccine history at this time.');
      res.render("vaccine_history", { vaccines: [] });
    });
});

app.get("/vaccine-info", (req, res) => {
  res.render("vaccine-info", { title: "Vaccine Information" });
});

// =========================
//  Routes
// =========================
app.use("/", require("./routes/index"));
app.use("/auth", require("./routes/auth"));
app.use("/appointments", require("./routes/appointments"));
app.use("/vaccine", require("./routes/vaccine"));
app.use("/admin", require("./routes/admin")); // ✅ only once!

// =========================
//  404 Handler
// =========================
app.use((req, res) => {
  res.status(404).render("404", { title: "Page Not Found" });
});

// =========================
//  Start Server
// =========================
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(` Server running on http://localhost:${PORT}`));
