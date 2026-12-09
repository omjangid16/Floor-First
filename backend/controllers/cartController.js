import CartItem from "../models/CartItem.js";
import Product from "../models/Product.js";

const evaluateProductAvailability = (product) => {
  if (!product || product.isArchived || !product.isVisible || ["Draft", "Inactive"].includes(product.status)) {
    return {
      issue: "hidden",
      message: "This product is no longer available.",
    };
  }
  if (product.status === "Discontinued" || product.availabilityStatus === "Discontinued") {
    return {
      issue: "discontinued",
      message: "This product has been discontinued.",
    };
  }
  if (!product.inStock || product.availabilityStatus === "Out of Stock") {
    return {
      issue: "out_of_stock",
      message: "This product is currently out of stock.",
    };
  }
  return { issue: null, message: "" };
};

// @desc    Get current user's cart items hydrated with live MongoDB product data
// @route   GET /api/cart
export const getCart = async (req, res, next) => {
  try {
    const items = await CartItem.find({ user: req.user._id });
    const productIds = items.map((i) => i.product_id);
    const dbProducts = await Product.find({ id: { $in: productIds } });
    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

    const enriched = items.map((item) => {
      const json = item.toJSON();
      const dbProd = productMap.get(item.product_id);
      const avail = evaluateProductAvailability(dbProd);
      return {
        ...json,
        product: dbProd && avail.issue !== "hidden" ? Product.toPublicJSON(dbProd) : null,
        availabilityIssue: avail.issue,
        availabilityMessage: avail.message,
      };
    });

    res.json(enriched);
  } catch (error) {
    next(error);
  }
};

// @desc    Sync / replace entire cart for user
// @route   PUT /api/cart
export const syncCart = async (req, res, next) => {
  try {
    const { items } = req.body; // array of { product_id, area, installation }

    await CartItem.deleteMany({ user: req.user._id });

    if (Array.isArray(items) && items.length > 0) {
      const docs = items.map((item) => ({
        user: req.user._id,
        product_id: item.product_id,
        area: Math.max(0, Number(item.area) || 0),
        installation: Boolean(item.installation),
      }));
      await CartItem.insertMany(docs);
    }

    const currentItems = await CartItem.find({ user: req.user._id });
    res.json(currentItems);
  } catch (error) {
    next(error);
  }
};

// @desc    Add or update item in cart
// @route   POST /api/cart
export const addToCart = async (req, res, next) => {
  try {
    const { product_id, area, installation } = req.body;

    if (!product_id) {
      return res.status(400).json({ message: "product_id is required" });
    }

    const dbProd = await Product.findOne({ id: product_id });
    if (dbProd) {
      const avail = evaluateProductAvailability(dbProd);
      if (avail.issue) {
        return res.status(400).json({ message: avail.message, availabilityIssue: avail.issue });
      }
    }

    const item = await CartItem.findOneAndUpdate(
      { user: req.user._id, product_id },
      {
        $inc: { area: Math.max(0, Number(area) || 0) },
        $set: { installation: Boolean(installation) },
      },
      { returnDocument: "after", upsert: true }
    );

    res.status(200).json(item);
  } catch (error) {
    next(error);
  }
};

// @desc    Remove single item from cart
// @route   DELETE /api/cart/:productId
export const removeFromCart = async (req, res, next) => {
  try {
    await CartItem.deleteOne({
      user: req.user._id,
      product_id: req.params.productId,
    });
    res.json({ message: "Item removed from cart" });
  } catch (error) {
    next(error);
  }
};

// @desc    Clear entire cart
// @route   DELETE /api/cart
export const clearCart = async (req, res, next) => {
  try {
    await CartItem.deleteMany({ user: req.user._id });
    res.json({ message: "Cart cleared" });
  } catch (error) {
    next(error);
  }
};
