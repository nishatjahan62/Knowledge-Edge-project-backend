require("dotenv").config();
const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const app = express();
const port = process.env.PORT || 5000;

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
    const articleCollection = client.db("Assignment-11").collection("articles");
    const commentCollection = client.db("Assignment-11").collection("comments");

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

    // jwt token related api
    app.post("/jwt", async (req, res) => {
      const { email } = req.body;
      const user = { email };
      const token = jwt.sign(user, process.env.JWT_ACCESS_SECRET, {
        expiresIn: "1h",
      });
      res.send({ token });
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
