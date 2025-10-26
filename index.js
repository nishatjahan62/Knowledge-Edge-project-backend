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

  jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, (err, decoded) => {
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
const bookmarkCollection = db.collection("bookmarks");
    const authorsCollection = db.collection("Authors");
    const usersCollection = db.collection("users");

 //  Admin Middleware
    const verifyAdmin = async (req, res, next) => {
      try {
        const email = req.decoded?.email; // <- change from req.user?.email
        if (!email) {
          return res
            .status(401)
            .json({ error: "Unauthorized: No email found" });
        }

        const user = await usersCollection.findOne({ email });
        if (!user) return res.status(404).json({ error: "User not found" });

        if (user.role !== "admin") {
          return res.status(403).json({ error: "Forbidden: Admins only" });
        }

        req.userRole = user.role; // optional
        next();
      } catch (err) {
        console.error("Admin verification failed:", err);
        res.status(500).json({ error: "Internal server error" });
      }
    };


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
 app.get("/users/:email", verifyToken, async (req, res) => {
      const email = req.params.email;

      if (req.decoded.email !== email) {
        return res.status(403).send({ message: "forbidden access" });
      }

      const user = await usersCollection.findOne({ email });
      res.send(user);
    });

    app.get("/users/role/:email", verifyToken, async (req, res) => {
      try {
        const { email } = req.params;
        const user = await usersCollection.findOne({ email });
        if (!user) {
          return res.status(404).json({ role: "user" }); // default to user
        }
        res.json({ role: user.role || "user" });
      } catch (err) {
        console.error("Error fetching role:", err);
        res.status(500).json({ error: "Failed to fetch role" });
      }
    });

 app.get("/users", verifyToken, verifyAdmin, async (req, res) => {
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
// 🟠 Make Admin
app.patch("/users/:id/make-admin",verifyToken,verifyAdmin, async (req, res) => {
  try {
    const id = req.params;
    const result = await usersCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: { role: "admin" } }
    );
     if (result.matchedCount === 0) {
            return res.status(404).json({ error: "User not found" });
          }
    res.status(200).json({ success: true, message: "User promoted to admin", result });
  } catch (err) {
    res.status(500).json({ error: "Failed to promote user to admin" });
  }
});

// 🔴 Remove Admin
 app.patch(
      "/users/:id/remove-admin",verifyToken,verifyAdmin,
      async (req, res) => {
        try {
          const { id } = req.params;

          const result = await usersCollection.updateOne(
            { _id: new ObjectId(id) },
            { $set: { role: "user" } }
          );

          if (result.matchedCount === 0) {
            return res.status(404).json({ error: "User not found" });
          }

          res.json({
            success: true,
            message: "Admin removed, set back to user",
          });
        } catch (err) {
          console.error("Error removing admin:", err);
          res.status(500).json({ error: "Failed to remove admin" });
        }
      }
    );

// 🟣 Make Author
// Make Author + add to authors collection
app.patch("/users/:id/make-author", verifyToken, verifyAdmin, async (req, res) => {
  const { id } = req.params;

  try {
    const user = await usersCollection.findOne({ _id: new ObjectId(id) });
    if (!user) return res.status(404).json({ message: "User not found" });

    // Update role
    await usersCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: { role: "author" } }
    );

    // Add to authors collection if not already there
    const exists = await authorsCollection.findOne({ email: user.email });
    if (!exists) {
      await authorsCollection.insertOne({
        name: user.name,
        email: user.email,
        followers: [],
        photo: user.photoURL || "",
        created_at: new Date(),
      });
    }

    res.status(200).json({ success: true, message: "User promoted to author" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to promote user to author" });
  }
});

// ⚫ Remove Author
app.patch("/users/:id/remove-author", async (req, res) => {
  const id = req.params;
  const result = await usersCollection.updateOne(
    { _id: new ObjectId(id) },
    { $set: { role: "user" } }
  );
  res.status(200).json({ success: true, message: "Author role removed", result });
});


app.get("/all-authors",verifyToken, async (req, res) => {
  try {
    const authors = await authorsCollection.find({}).toArray();
    res.send(authors);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch authors" });
  }
});

app.post("/authors/:id/follow", verifyToken, async (req, res) => {
  const { id } = req.params;
  const userEmail = req.body.userEmail; // email of follower

  if (!userEmail) return res.status(400).json({ message: "Follower email required" });

  try {
    const author = await authorsCollection.findOne({ _id: new ObjectId(id) });
    if (!author) return res.status(404).json({ message: "Author not found" });

    if (author.followers.includes(userEmail)) {
      return res.status(400).json({ message: "Already following" });
    }

    await authorsCollection.updateOne(
      { _id: new ObjectId(id) },
      { $push: { followers: userEmail } }
    );

    res.json({ success: true, message: "Followed author successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to follow author" });
  }
});
app.get("/authors/:id/followers", verifyToken, async (req, res) => {
  const { id } = req.params;

  try {
    const author = await authorsCollection.findOne({ _id: new ObjectId(id) });
    if (!author) return res.status(404).json({ message: "Author not found" });

    res.json({ followers: author.followers });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch followers" });
  }
});


 // Delete user
    app.delete("/users/:id", verifyToken, verifyAdmin, async (req, res) => {
      try {
        const { id } = req.params;

        const user = await usersCollection.findOne({ _id: new ObjectId(id) });
        if (!user) return res.status(404).json({ message: "User not found" });

        // Delete user from MongoDB
        await usersCollection.deleteOne({ _id: new ObjectId(id) });

        res.json({ success: true, message: "User deleted successfully" });
      } catch (err) {
        console.error("Error deleting user:", err);
        res.status(500).json({ message: "Failed to delete user" });
      }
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



// Add or remove bookmark
app.post("/bookmarks", verifyToken, async (req, res) => {
  try {
    const { articleId, userEmail } = req.body;

    if (!articleId || !userEmail) {
      return res.status(400).json({ message: "Missing articleId or userEmail" });
    }

    const existingBookmark = await bookmarkCollection.findOne({ articleId, userEmail });

    if (existingBookmark) {
      // Remove bookmark
      await bookmarkCollection.deleteOne({ _id: existingBookmark._id });
      return res.json({ added: false, message: "Bookmark removed" });
    }

    // Add bookmark
    const result = await bookmarkCollection.insertOne({
      articleId,
      userEmail,
      createdAt: new Date(),
    });

    res.json({ added: true, message: "Bookmark added", bookmarkId: result.insertedId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Bookmark action failed" });
  }
});

// Get all bookmarks for a user
app.get("/bookmarks/:email", verifyToken, async (req, res) => {
  try {
    const { email } = req.params;

    const bookmarks = await bookmarkCollection
      .find({ userEmail: email })
      .toArray();

    // Optionally, populate article details
    const bookmarkedArticles = await Promise.all(
      bookmarks.map(async (bm) => {
        const article = await articleCollection.findOne({ _id: new ObjectId(bm.articleId) });
        return article ? { ...article, bookmarkedAt: bm.createdAt } : null;
      })
    );

    res.json(bookmarkedArticles.filter(Boolean));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch bookmarks" });
  }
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
