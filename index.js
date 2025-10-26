require("dotenv").config();
const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const app = express();
const port = process.env.PORT || 3000;

const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");

// middleWares
app.use(cors());
app.use(express.json());

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.gom6gdt.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

// jwt middleWare
const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).send({ message: "Unauthorized access" });
  }
  const token = authHeader.split(" ")[1];

  jwt.verify(token, process.env.JWT_ACCESS_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).send({ message: "Forbidden -invalid token" });
    }
    req.decoded = decoded;
    console.log("decoded ", decoded);
    next();
  });
};

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    // await client.connect();
    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
       const db = client.db("Assignment-11");
     const articleCollection = client.db("Assignment-11").collection("articles");
    const commentCollection = client.db("Assignment-11").collection("comments");

    const authorsCollection = db.collection("authors");
    const usersCollection = db.collection("users");

    app.post("/jwt", async (req, res) => {
      const userEmail = req.body.email;

      const user = await usersCollection.findOne({ email: userEmail });
      if (!user) {
        return res.status(404).send({ message: "User not found" });
      }

      const token = jwt.sign(
        { email: userEmail, role: user.role || "user" },
        process.env.ACCESS_TOKEN_SECRET,
        { expiresIn: "30d" }
      );

      res.send({ token });
    });


app.post("/user", async (req, res) => {
  try {
    const { name, email, photoURL } = req.body;

    if (!email || !name) {
      return res.status(400).json({ error: "Name and email are required" });
    }

    // Check if user already exists
    const existingUser = await usersCollection.findOne({ email });

    if (existingUser) {
      return res.status(200).json({
        message: "User already exists",
        userId: existingUser._id,
      });
    }

    // Create new user with default role "user"
    const newUser = {
      name,
      email,
      photoURL: photoURL || "",
      role: "user", // default role
      created_at: new Date(),
      last_log_in: new Date(),
    };

    const result = await usersCollection.insertOne(newUser);

    res.status(201).json({
      success: true,
      message: "New user registered successfully",
      userId: result.insertedId,
    });
  } catch (err) {
    console.error("Error registering user:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});
app.get("/users", async (req, res) => {
  try {
    const users = await usersCollection.find({}).toArray();
    res.status(200).json(users);
  } catch (err) {
    console.error("Error fetching users:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ===================== USER ROLE MANAGEMENT =====================

// 🟢 Get all users (with optional role filter or search)
app.get("/users", async (req, res) => {
  try {
    const { search, role } = req.query;
    const query = {};

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
      ];
    }

    if (role) {
      query.role = role;
    }

    const users = await usersCollection.find(query).toArray();
    res.status(200).json(users);
  } catch (err) {
    console.error("Error fetching users:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// 🟠 Make Admin
app.patch("/users/make-admin/:id", verifyToken, async (req, res) => {
  try {
    const id = req.params.id;
    const result = await usersCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: { role: "admin" } }
    );
    res.status(200).json({ success: true, message: "User promoted to admin", result });
  } catch (err) {
    res.status(500).json({ error: "Failed to promote user to admin" });
  }
});

// 🔴 Remove Admin
app.patch("/users/remove-admin/:id", verifyToken, async (req, res) => {
  try {
    const id = req.params.id;
    const result = await usersCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: { role: "user" } }
    );
    res.status(200).json({ success: true, message: "Admin role removed", result });
  } catch (err) {
    res.status(500).json({ error: "Failed to remove admin role" });
  }
});

// 🟣 Make Author
app.patch("/users/make-author/:id", verifyToken, async (req, res) => {
  try {
    const id = req.params.id;
    const result = await usersCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: { role: "author" } }
    );
    res.status(200).json({ success: true, message: "User promoted to author", result });
  } catch (err) {
    res.status(500).json({ error: "Failed to promote user to author" });
  }
});

// ⚫ Remove Author
app.patch("/users/remove-author/:id", verifyToken, async (req, res) => {
  try {
    const id = req.params.id;
    const result = await usersCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: { role: "user" } }
    );
    res.status(200).json({ success: true, message: "Author role removed", result });
  } catch (err) {
    res.status(500).json({ error: "Failed to remove author role" });
  }
});

// 🟢 Get users by role (e.g. /users/role/admin)
app.get("/users/role/:role", async (req, res) => {
  try {
    const role = req.params.role;
    const users = await usersCollection.find({ role }).toArray();
    res.status(200).json(users);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch users by role" });
  }
});


app.get("/users", async (req, res) => {
  const { search } = req.query;
  const query = search
    ? {
        $or: [
          { name: { $regex: search, $options: "i" } },
          { email: { $regex: search, $options: "i" } },
        ],
      }
    : {};

  const users = await usersCollection.find(query).toArray();
  res.send(users);
});



    app.get("/all-articles", async (req, res) => {
      const category = req.query.category;
      const query = {};
      if (category) {
        query.category = category;
      }
      const cursor = articleCollection.find(query);
      const result = await cursor.toArray();
      const articleWithCounts = await Promise.all(
        result.map(async (article) => {
          const comments = await commentCollection.countDocuments({
            article_id: article._id.toString(),
          });

          return {
            ...article,
            likeUsers: article.likes || [],
            likes: article.likes?.length || 0,
            comments,
          };
        })
      );
      res.send(articleWithCounts);
    });
    app.get("/featured-articles", async (req, res) => {
      const cursor = articleCollection.find().sort({ publication_date: -1 });
      const result = await cursor.limit(6).toArray();

      const articleWithCounts = await Promise.all(
        result.map(async (article) => {
          const comments = await commentCollection.countDocuments({
            article_id: article._id.toString(),
          });

          return {
            ...article,
            likeUsers: article.likes || [],
            likes: article.likes?.length || 0,
            comments,
          };
        })
      );
      res.send(articleWithCounts);
    });

    app.get("/articles", async (req, res) => {
      const category = req.query.category;
      const authorEmail = req.query.email;

    

      const query = {};
      if (category) {
        query.category = category;
      }
      if (authorEmail) {
        query.author_email = authorEmail;
      }
      const result = await articleCollection.find(query).toArray();

      const articleWithCounts = await Promise.all(
        result.map(async (article) => {
          const comments = await commentCollection.countDocuments({
            article_id: article._id.toString(),
          });

          return {
            ...article,
            likeUsers: article.likes || [],
            likes: article.likes?.length || 0,
            comments,
          };
        })
      );
      res.send(articleWithCounts);
    });
    app.get("/articles/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await articleCollection.findOne(query);
      res.send(result);
    });
    app.get("/articles/:id/comments", async (req, res) => {
      const article_id = req.params.id;
      const cursor = commentCollection
        .find({ article_id })
        .sort({ created_at: -1 });
      const result = await cursor.toArray();
      res.send(result);
    });
    app.get("/articles/:id/likes", async (req, res) => {
      const articleId = req.params.id;
      const query = { _id: new ObjectId(articleId) };
      const result = await articleCollection.findOne(query);
      res.send({ likeCount: result.likes?.length || 0 });
    });

    // protected routes

    app.post("/articles", verifyToken, async (req, res) => {
      const newArticle = req.body;
      const result = await articleCollection.insertOne(newArticle);
      res.send(result);
    });
    app.delete("/articles/:id", verifyToken, async (req, res) => {
      const id = req.params.id;
      const articleId = { _id: new ObjectId(id) };
      const result = await articleCollection.deleteOne(articleId);
      res.send(result);
    });
    app.put("/update-article/:id", verifyToken, async (req, res) => {
      const id = req.params.id;
      const data = req.body;
      const query = { _id: new ObjectId(id) };
      const updateDoc = {
        $set: data,
      };
      const result = await articleCollection.updateOne(query, updateDoc);
      res.send(result);
    });

    app.post("/articles/:id/comments", verifyToken, async (req, res) => {
      const article_id = req.params.id;
      const { user_name, user_photo, comment } = req.body;
      const newComment = {
        article_id,
        user_name,
        user_photo,
        comment,
        created_at: new Date(),
      };

      const result = await commentCollection.insertOne(newComment);
      res.send(result);
    });

    app.post("/articles/:id/like", verifyToken, async (req, res) => {
      const articleId = req.params.id;
      const { user_email } = req.body;
      const query = { _id: new ObjectId(articleId) };
      const article = await articleCollection.findOne(query);

      if (article.likes && article.likes.includes(user_email)) {
        return res.send({
          alreadyLiked: true,
          likeCount: article.likes.length,
        });
      }

      await articleCollection.updateOne(
        { _id: new ObjectId(articleId) },
        { $addToSet: { likes: user_email } }
      );

      const updatedArticle = await articleCollection.findOne({
        _id: new ObjectId(articleId),
      });
      res.send({ alreadyLiked: false, likeCount: updatedArticle.likes.length });
    });



app.post("/api/bookmarks", verifyToken, async (req, res) => {
  const { userEmail, articleId } = req.body;
  const existing = await bookmarkCollection.findOne({ userEmail });

  if (existing?.articles?.includes(articleId)) {
   
    await bookmarkCollection.updateOne(
      { userEmail },
      { $pull: { articles: articleId } }
    );
    return res.send({ added: false });
  }

  await bookmarkCollection.updateOne(
    { userEmail },
    { $addToSet: { articles: articleId } },
    { upsert: true }
  );
  res.send({ added: true });
});


app.get("/api/bookmarks/:email", verifyToken, async (req, res) => {
  const email = req.params.email;
  const userBookmarks = await bookmarkCollection.findOne({ userEmail: email });
  res.send(userBookmarks?.articles || []);
});


// Get all authors
app.get("/authors", async (req, res) => {
  const authors = await authorsCollection.find({}).toArray();
  res.send(authors);
});

// Follow an author
app.post("/authors/:id/follow", verifyToken, async (req, res) => {
  const authorId = req.params.id;
  const userEmail = req.decoded.email; // get logged-in user email

  // update followers array
  const result = await authorsCollection.updateOne(
    { _id: new ObjectId(authorId) },
    { $addToSet: { followers: userEmail } } // ensures no duplicates
  );

  // get updated author info
  const updatedAuthor = await authorsCollection.findOne({ _id: new ObjectId(authorId) });

  res.send({
    message: "Followed successfully",
    followersCount: updatedAuthor.followers.length,
  });
});

// Unfollow an author
app.post("/authors/:id/unfollow", verifyToken, async (req, res) => {
  const authorId = req.params.id;
  const userEmail = req.decoded.email;

  await authorsCollection.updateOne(
    { _id: new ObjectId(authorId) },
    { $pull: { followers: userEmail } }
  );

  const updatedAuthor = await authorsCollection.findOne({ _id: new ObjectId(authorId) });
  res.send({
    message: "Unfollowed successfully",
    followersCount: updatedAuthor.followers.length,
  });
});




    

    // console.log(
    //   "Pinged your deployment. You successfully connected to MongoDB!"
    // );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);
app.get("/", (req, res) => {
  res.send("Assignment-11 is running!");
});

app.listen(port, () => {
  console.log(`Assignment on  port ${port}`);
});
