const router = require('express').Router();
const crypto = require('crypto');
const Razorpay = require('razorpay');
const protect = require('../middleware/auth');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
 
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID || 'key_id',
  key_secret: process.env.RAZORPAY_KEY_SECRET || 'key_secret',
});
 
// @route   POST /api/payment/order
router.post('/order', protect, async (req, res) => {
  try {
    const { amount } = req.body;
    if (!amount || amount <= 0) {
      return res.status(400).json({ success: false, msg: 'Please provide a valid amount' });
    }
    const options = {
      amount: Math.round(amount * 100),
      currency: 'INR',
      receipt: `receipt_${Date.now()}`,
      notes: { userId: req.user._id.toString() },
    };
    const order = await razorpay.orders.create(options);
    await Transaction.create({
      userId: req.user._id,
      type: 'credit',
      amount,
      description: 'Add money to wallet',
      razorpayOrderId: order.id,
      status: 'pending',
    });
    res.json({
      success: true,
      orderId: order.id,
      amount,
      currency: 'INR',
      keyId: process.env.RAZORPAY_KEY_ID,
    });
  } catch (err) {
    res.status(500).json({ success: false, msg: err.message });
  }
});
 
// @route   POST /api/payment/generate-sig
// @desc    Generate HMAC signature for frontend testing
// @access  Private
router.post('/generate-sig', protect, (req, res) => {
  const { orderId, paymentId } = req.body;
  if (!orderId || !paymentId) {
    return res.status(400).json({ success: false, msg: 'orderId and paymentId required' });
  }
  const signature = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(orderId + '|' + paymentId)
    .digest('hex');
  res.json({ success: true, signature });
});
 
// @route   POST /api/payment/verify
router.post('/verify', protect, async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, msg: 'Missing payment fields' });
    }
    const body = razorpay_order_id + '|' + razorpay_payment_id;
    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(body)
      .digest('hex');
    if (expectedSignature !== razorpay_signature) {
      await Transaction.findOneAndUpdate(
        { razorpayOrderId: razorpay_order_id },
        { status: 'failed' }
      );
      return res.status(400).json({ success: false, msg: 'Payment verification failed: invalid signature' });
    }
    const txn = await Transaction.findOneAndUpdate(
      { razorpayOrderId: razorpay_order_id },
      { razorpayPaymentId: razorpay_payment_id, status: 'success' },
      { returnDocument: 'after' }
    );
    if (!txn) {
      return res.status(404).json({ success: false, msg: 'Transaction not found' });
    }
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $inc: { balance: txn.amount } },
      { returnDocument: 'after' }
    );
    res.json({
      success: true,
      msg: 'Payment verified and wallet credited',
      amount: txn.amount,
      newBalance: updatedUser.balance,
    });
  } catch (err) {
    res.status(500).json({ success: false, msg: err.message });
  }
});
 
// @route   POST /api/payment/refund (BONUS)
router.post('/refund', protect, async (req, res) => {
  try {
    const { paymentId, amount } = req.body;
    if (!paymentId || !amount || amount <= 0) {
      return res.status(400).json({ success: false, msg: 'Please provide paymentId and amount' });
    }
    const user = await User.findById(req.user._id);
    if (user.balance < amount) {
      return res.status(400).json({ success: false, msg: 'Insufficient wallet balance for refund' });
    }
    const refund = await razorpay.payments.refund(paymentId, {
      amount: Math.round(amount * 100),
    });
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $inc: { balance: -amount } },
      { returnDocument: 'after' }
    );
    await Transaction.create({
      userId: req.user._id,
      type: 'refund',
      amount,
      description: 'Refund processed',
      razorpayPaymentId: paymentId,
      status: 'success',
    });
    res.json({
      success: true,
      msg: 'Refund initiated successfully',
      refundId: refund.id,
      amount,
      newBalance: updatedUser.balance,
    });
  } catch (err) {
    res.status(500).json({ success: false, msg: err.message });
  }
});
 
// @route   POST /api/payment/webhook (BONUS)
router.post('/webhook', async (req, res) => {
  try {
    const webhookSecret = process.env.RAZORPAY_KEY_SECRET;
    const receivedSignature = req.headers['x-razorpay-signature'];
    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(JSON.stringify(req.body))
      .digest('hex');
    if (receivedSignature !== expectedSignature) {
      return res.status(400).json({ success: false, msg: 'Invalid webhook signature' });
    }
    const event = req.body.event;
    const paymentEntity = req.body?.payload?.payment?.entity;
    if (event === 'payment.captured' && paymentEntity) {
      const { id: paymentId, order_id: orderId, amount } = paymentEntity;
      const txn = await Transaction.findOne({ razorpayOrderId: orderId });
      if (txn && txn.status !== 'success') {
        await Transaction.findOneAndUpdate(
          { razorpayOrderId: orderId },
          { razorpayPaymentId: paymentId, status: 'success' }
        );
        await User.findByIdAndUpdate(txn.userId, {
          $inc: { balance: amount / 100 },
        });
        console.log(`Webhook: Wallet credited ₹${amount / 100} for user ${txn.userId}`);
      }
    }
    res.json({ success: true, status: 'ok' });
  } catch (err) {
    res.status(500).json({ success: false, msg: err.message });
  }
});
 
module.exports = router;
 