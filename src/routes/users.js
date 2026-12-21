const express = require('express');
const {
	authenticate,
	authorizeRoles,
	authorizeAdminOrSelf
} = require('../middlewares/auth');
const {
	validateUserId,
	validateCreateUser,
	validatePutUser,
	validatePatchUser,
	validateListUsersQuery
} = require('../middlewares/validateUser');
const {
	createUser,
	readUsers,
	readUser,
	updateUser,
	deleteUser
} = require('../controllers/users');

const router = express.Router();

router.post(
	'/',
	authenticate,
	authorizeRoles('admin'),
	validateCreateUser,
	createUser
);
router.get(
	'/',
	authenticate,
	authorizeRoles('admin'),
	validateListUsersQuery,
	readUsers
);
router.get(
	'/:id',
	authenticate,
	validateUserId,
	authorizeAdminOrSelf,
	readUser
);
router.put(
	'/:id',
	authenticate,
	validateUserId,
	authorizeAdminOrSelf,
	validatePutUser,
	updateUser
);
router.patch(
	'/:id',
	authenticate,
	validateUserId,
	authorizeAdminOrSelf,
	validatePatchUser,
	updateUser
);
router.delete(
	'/:id',
	authenticate,
	validateUserId,
	authorizeAdminOrSelf,
	deleteUser
);

module.exports = router;
