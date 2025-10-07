// utils/cdnUploadService.js
const AWS = require("aws-sdk");
const path = require("path");
const { v4: uuidv4 } = require("uuid");
const fs = require("fs");

/**
 * Service for handling file uploads to DigitalOcean Spaces CDN
 */
class CDNUploadService {
  constructor() {
    // Initialize S3 client with DigitalOcean Spaces configuration
    this.s3 = new AWS.S3({
      accessKeyId: process.env.DO_SPACES_ACCESS_KEY || "DO00QZWRH6GVPKE8VKDK",
      secretAccessKey:
        process.env.DO_SPACES_SECRET_KEY ||
        "ISxuJ1oJV4EOGNrExSk6MdqaZxhlJjWb8Wn0fsWKF5I",
      endpoint: new AWS.Endpoint(
        process.env.DO_SPACES_ENDPOINT || "https://blr1.digitaloceanspaces.com"
      ),
      region: process.env.DO_SPACES_REGION || "blr1",
      signatureVersion: "v4",
    });
    this.bucketName = process.env.DO_SPACES_BUCKET || "8views-org-docs";
  }

  /**
   * Upload a file to DigitalOcean Spaces
   * @param {Object} file - Multer file object
   * @param {string} folder - Optional folder path in the bucket
   * @returns {Promise<Object>} - Upload result with file metadata
   */
  async uploadFile(file, folder = "management-suite") {
    try {
      //console.log(file);
      // Generate unique filename
      const uniqueId = uuidv4();
      const timestamp = Date.now();
      const fileExtension = path.extname(file.originalname);
      const fileName = `${uniqueId}-${timestamp}${fileExtension}`;

      // Full path in the CDN - directly in the folder without 'escalations'
      const filePath = `${folder}/${fileName}`;

      // Prepare upload parameters
      const params = {
        Bucket: this.bucketName,
        Key: filePath,
        Body: fs.createReadStream(file.path), // For disk storage
        ContentType: file.mimetype,
        ACL: "public-read", // Make the file publicly accessible
        Metadata: {
          originalname: encodeURIComponent(file.originalname), // Store original filename in metadata
        },
      };

      // console.log(params);
      // Log the upload attempt
      console.log(`Attempting to upload ${file.originalname} to ${filePath}`);

      // Perform the upload
      const uploadResult = await this.s3.upload(params).promise();

      // Log successful upload
      console.log(`Successfully uploaded to ${uploadResult.Location}`);

      // Return upload details
      return {
        cdnUrl: uploadResult.Location,
        cdnKey: filePath,
        originalName: file.originalname,
        fileType: fileExtension.substring(1), // Remove the dot from extension
        size: file.size,
        mimetype: file.mimetype,
      };
    } catch (error) {
      console.error(`Error uploading file to CDN: ${error}`);
      throw new Error(`Failed to upload file to CDN: ${error.message}`);
    }
  }

  /**
   * Delete a file from DigitalOcean Spaces
   * @param {string} cdnKey - File path/key in the bucket
   * @returns {Promise<Object>} - Deletion result
   */
  async deleteFile(cdnKey) {
    try {
      const params = {
        Bucket: this.bucketName,
        Key: cdnKey,
      };

      console.log(`Attempting to delete file: ${cdnKey} from bucket ${this.bucketName}`);
      const result = await this.s3.deleteObject(params).promise();
      console.log(`Successfully deleted file: ${cdnKey}`);

      return {
        success: true,
        key: cdnKey,
      };
    } catch (error) {
      console.error(`Error deleting file from CDN: ${error.message}`);
      throw new Error(`Failed to delete file from CDN: ${error.message}`);
    }
  }
}

module.exports = new CDNUploadService();