let multer = require('multer')
let path = require('path')

let storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, path.join(__dirname, '..', 'uploads'))
    },
    filename: function (req, file, cb) {
        let ext = path.extname(file.originalname)
        let name = Date.now() + '-' + Math.round(Math.random() * 2000000000) + ext
        cb(null, name)
    }
})

module.exports = multer({
    storage: storage,
    limits: { fileSize: 10 * 1024 * 1024 }
})
