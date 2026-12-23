import multer from "multer";
export const upload=multer({
  storage:multer.memoryStorage(),
  limits:{fileSize:5*1024*1024,files:1,fields:0,parts:1},
  fileFilter(_req,file,cb){cb(null,file.mimetype==="application/pdf");}
});
