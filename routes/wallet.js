const router = require('express').Router();
const protect = require('../middleware/auth');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
 
// @route   GET /api/wallet/balance
router.get('/balance', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('name email balance');
    res.json({
      success: true,
      name: user.name,
      email: user.email,
      balance: user.balance,
    });
  } catch (err) {
    res.status(500).json({ success: false, msg: err.message });
  }
});
 
// @route   GET /api/wallet/transactions
router.get('/transactions', protect, async (req, res) => {
  try {
    const transactions = await Transaction.find({ userId: req.user._id })
      .sort({ createdAt: -1 });
    res.json({
      success: true,
      count: transactions.length,
      transactions,
    });
  } catch (err) {
    res.status(500).json({ success: false, msg: err.message });
  }
});
 
// @route   POST /api/wallet/transfer
// @desc    Transfer money from one wallet to another
// @access  Private
router.post('/transfer', protect, async (req, res) => {
  try {
    const { toEmail, amount } = req.body;
 
    if (!toEmail || !amount || amount <= 0) {
      return res.status(400).json({ success: false, msg: 'Please provide recipient email and amount' });
    }
 
    const sender = await User.findById(req.user._id);
    if (sender.balance < amount) {
      return res.status(400).json({ success: false, msg: 'Insufficient balance' });
    }
 
    const receiver = await User.findOne({ email: toEmail });
    if (!receiver) {
      return res.status(404).json({ success: false, msg: 'Recipient not found' });
    }
 
    if (sender.email === toEmail) {
      return res.status(400).json({ success: false, msg: 'Cannot transfer to yourself' });
    }
 
    await User.findByIdAndUpdate(sender._id, { $inc: { balance: -amount } });
    await User.findByIdAndUpdate(receiver._id, { $inc: { balance: amount } });
 
    await Transaction.create({
      userId: sender._id,
      type: 'debit',
      amount,
      description: `Transfer to ${receiver.name} (${toEmail})`,
      status: 'success',
    });
 
    await Transaction.create({
      userId: receiver._id,
      type: 'credit',
      amount,
      description: `Received from ${sender.name} (${sender.email})`,
      status: 'success',
    });
 
    const updatedSender = await User.findById(sender._id);
 
    res.json({
      success: true,
      msg: `₹${amount} transferred to ${receiver.name}`,
      newBalance: updatedSender.balance,
    });
 
  } catch (err) {
    res.status(500).json({ success: false, msg: err.message });
  }
});
 
module.exports = router;