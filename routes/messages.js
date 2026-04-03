var express = require('express')
var router = express.Router()
let mongoose = require('mongoose')
let path = require('path')
let { checkLogin } = require('../utils/authHandler')
let messageModel = require('../schemas/messages')
let userModel = require('../schemas/users')
let messageUpload = require('../utils/messageUpload')

function maybeMessageFileUpload(req, res, next) {
    let ct = req.headers['content-type'] || ''
    if (ct.includes('multipart/form-data')) {
        return messageUpload.single('file')(req, res, next)
    }
    next()
}

router.get('/', checkLogin, async function (req, res, next) {
    try {
        let me = new mongoose.Types.ObjectId(req.user._id)
        let rows = await messageModel.aggregate([
            {
                $match: {
                    $or: [{ from: me }, { to: me }]
                }
            },
            {
                $addFields: {
                    otherUser: {
                        $cond: {
                            if: { $eq: ['$from', me] },
                            then: '$to',
                            else: '$from'
                        }
                    }
                }
            },
            { $sort: { createdAt: -1 } },
            {
                $group: {
                    _id: '$otherUser',
                    lastMessage: { $first: '$$ROOT' }
                }
            },
            { $replaceRoot: { newRoot: '$lastMessage' } },
            { $sort: { createdAt: -1 } }
        ])

        let populated = await messageModel.populate(rows, [
            { path: 'from', select: 'username email fullName avatarUrl' },
            { path: 'to', select: 'username email fullName avatarUrl' }
        ])
        res.send(populated)
    } catch (err) {
        res.status(400).send({ message: err.message })
    }
})

router.get('/:userId', checkLogin, async function (req, res, next) {
    try {
        let me = req.user._id
        let other = req.params.userId
        if (!mongoose.Types.ObjectId.isValid(other)) {
            return res.status(400).send({ message: 'userId khong hop le' })
        }
        let list = await messageModel
            .find({
                $or: [
                    { from: me, to: other },
                    { from: other, to: me }
                ]
            })
            .sort({ createdAt: 1 })
            .populate('from', 'username email fullName avatarUrl')
            .populate('to', 'username email fullName avatarUrl')
        res.send(list)
    } catch (err) {
        res.status(400).send({ message: err.message })
    }
})

router.post('/', checkLogin, maybeMessageFileUpload, async function (req, res, next) {
    try {
        let toId = req.body.to
        if (!toId || !mongoose.Types.ObjectId.isValid(toId)) {
            return res.status(400).send({ message: 'to (userId) khong hop le' })
        }
        let exists = await userModel.findOne({ _id: toId, isDeleted: false })
        if (!exists) {
            return res.status(404).send({ message: 'khong tim thay nguoi nhan' })
        }
        if (String(toId) === String(req.user._id)) {
            return res.status(400).send({ message: 'khong the gui tin cho chinh minh' })
        }

        let messageContent
        if (req.file) {
            let relPath = path.join('uploads', req.file.filename).replace(/\\/g, '/')
            messageContent = {
                type: 'file',
                text: relPath
            }
        } else {
            let text = (req.body.text || '').trim()
            if (!text) {
                return res.status(400).send({ message: 'noi dung text khong duoc de trong' })
            }
            messageContent = {
                type: 'text',
                text: text
            }
        }

        let doc = await messageModel.create({
            from: req.user._id,
            to: toId,
            messageContent: messageContent
        })
        let out = await messageModel
            .findById(doc._id)
            .populate('from', 'username email fullName avatarUrl')
            .populate('to', 'username email fullName avatarUrl')
        res.send(out)
    } catch (err) {
        res.status(400).send({ message: err.message })
    }
})

module.exports = router
