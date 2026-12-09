import Order from "../models/Order.js";
import CartItem from "../models/CartItem.js";
import Product from "../models/Product.js";

// @desc    Get user's orders
// @route   GET /api/orders
export const getMyOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({ user: req.user._id }).sort({ placed_at: -1 });
    res.json(orders);
  } catch (error) {
    next(error);
  }
};

// @desc    Create new order with authoritative DB price & availability revalidation
// @route   POST /api/orders
export const createOrder = async (req, res, next) => {
  const decrementedRecords = [];

  const rollbackStock = async () => {
    for (const rec of decrementedRecords) {
      try {
        const restored = await Product.findByIdAndUpdate(
          rec.productId,
          { $inc: { stockQuantity: rec.qty } },
          { returnDocument: "after" }
        );
        if (restored) {
          await restored.save();
        }
      } catch (err) {
        console.error("[Order Rollback] Failed to restore stock:", err.message);
      }
    }
  };

  try {
    const { items, shippingAddress, customerInfo, notes } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: "No order items provided" });
    }

    const validatedOrderItems = [];
    let computedSubtotal = 0;
    let orderCurrency = "AED";

    for (let idx = 0; idx < items.length; idx++) {
      const rawItem = items[idx];
      const pid = String(rawItem.product?.id || rawItem.product_id || "").trim();
      if (!pid) {
        await rollbackStock();
        return res.status(400).json({ message: `Order item #${idx + 1} is missing product_id` });
      }

      const product = await Product.findOne({
        $or: [{ id: pid }, { sku: pid.toUpperCase() }],
      });

      if (!product || product.isArchived || !product.isVisible || product.status !== "Active") {
        await rollbackStock();
        return res.status(400).json({
          message: `Product "${rawItem.product_name || pid}" is no longer available for purchase.`,
          product_id: pid,
          reason: "unavailable",
        });
      }

      if (product.status === "Discontinued" || product.availabilityStatus === "Discontinued") {
        await rollbackStock();
        return res.status(400).json({
          message: `Product "${product.name}" has been discontinued.`,
          product_id: pid,
          reason: "discontinued",
        });
      }

      if (!product.inStock || product.availabilityStatus === "Out of Stock") {
        await rollbackStock();
        return res.status(400).json({
          message: `Product "${product.name}" is currently out of stock.`,
          product_id: pid,
          reason: "out_of_stock",
        });
      }

      const area = Math.max(0, Number(rawItem.area) || 0);
      const quantity = Math.max(1, Number(rawItem.quantity) || 1);
      const effectiveUnits = area > 0 ? area : quantity;
      const includeInstall = Boolean(rawItem.includeInstallation ?? rawItem.installation);

      // Atomic stock decrement for stocked products (In Stock / Low Stock)
      if (["In Stock", "Low Stock"].includes(product.availabilityStatus)) {
        const updatedProduct = await Product.findOneAndUpdate(
          {
            _id: product._id,
            stockQuantity: { $gte: effectiveUnits },
            isArchived: { $ne: true },
            isVisible: true,
            status: "Active",
            availabilityStatus: { $in: ["In Stock", "Low Stock"] },
          },
          { $inc: { stockQuantity: -effectiveUnits } },
          { returnDocument: "after" }
        );

        if (!updatedProduct) {
          await rollbackStock();
          return res.status(409).json({
            message: `Insufficient stock for "${product.name}" (requested ${effectiveUnits} ${product.stockUnit || "units"}, available ${product.stockQuantity}).`,
            product_id: pid,
            reason: "insufficient_stock",
          });
        }

        decrementedRecords.push({ productId: product._id, qty: effectiveUnits });
        // Re-save so availabilityStatus updates to Low Stock / Out of Stock automatically if threshold crossed
        await updatedProduct.save();
      }

      // Authoritative pricing from MongoDB — never trust client prices
      const unitPrice = Number(product.sellingPrice) || 0;
      const installRate = includeInstall ? Number(product.installationPrice ?? 25) : 0;
      const lineTotal = Number(((unitPrice + installRate) * effectiveUnits).toFixed(2));
      computedSubtotal = Number((computedSubtotal + lineTotal).toFixed(2));
      if (idx === 0 && product.currency) {
        orderCurrency = product.currency;
      }

      validatedOrderItems.push({
        product_id: product.id,
        sku: product.sku,
        product_name: product.websiteDisplayName || product.name,
        image: product.thumbnail || product.image || "",
        area,
        quantity,
        unit_price: unitPrice,
        mrp: Number(product.mrp) || unitPrice,
        discount_percent: Number(product.discountPercent) || 0,
        pricing_unit: product.pricingUnit || "sqft",
        installation_price: Number(product.installationPrice ?? 25),
        currency: product.currency || "AED",
        installation: includeInstall,
        line_total: lineTotal,
      });
    }

    const order = await Order.create({
      user: req.user._id,
      order_items: validatedOrderItems,
      subtotal: computedSubtotal,
      total: computedSubtotal,
      currency: orderCurrency,
      shippingAddress,
      customerInfo,
      notes: notes || "",
      status: "processing",
    });

    // Clear cart for this user after successful order creation
    await CartItem.deleteMany({ user: req.user._id });

    res.status(201).json(order);
  } catch (error) {
    await rollbackStock();
    next(error);
  }
};

// @desc    Get order by ID
// @route   GET /api/orders/:id
export const getOrderById = async (req, res, next) => {
  try {
    const order = await Order.findOne({
      _id: req.params.id,
      user: req.user._id,
    });

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    res.json(order);
  } catch (error) {
    next(error);
  }
};
