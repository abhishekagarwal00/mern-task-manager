const router = require('express').Router();
const mongoose = require('mongoose');
const ctrl = require('../controllers/taskController');
const { protect } = require('../middleware/auth');

router.use(protect); // every task route requires a valid JWT

// Reject malformed ids with a clear 400 before they reach the database
router.param('id', (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid task id' });
  next();
});

router.get('/stats', ctrl.getStats); // must be declared before '/:id'
router.route('/').get(ctrl.getTasks).post(ctrl.createTask);
router.route('/:id').put(ctrl.updateTask).delete(ctrl.deleteTask);

module.exports = router;
