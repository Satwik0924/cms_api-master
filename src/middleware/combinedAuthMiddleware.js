// src/middleware/combinedAuthMiddleware.js
const jwt = require("jsonwebtoken");
const Client = require("../models/clients");
const User = require("../models/user");

/**
 * Combined authentication middleware that supports both:
 * - Bearer token authentication (through Authorization header)
 * - API key authentication (through x-api-key header)
 */
const combinedAuthMiddleware = async (req, res, next) => {
  // Add debugging to see the actual path and headers
  console.log("Request path:", req.path);
  console.log("Full URL:", req.originalUrl);
  console.log("Auth header:", req.headers.authorization); // Debug the auth header
  console.log("x-api-key:", req.headers["x-api-key"]); // Debug the API key

  // Unprotected routes that bypass authentication
  const unprotectedRoutes = [
    "/api/auth/login",
    "/auth/login",
    "/login",
    "/api/auth/register-client",
    "/auth/register-client",
    "/register-client",
  ];

  // Check if the path ends with one of the unprotected routes
  const isUnprotected = unprotectedRoutes.some(
    (route) => req.path === route || req.originalUrl === route
  );

  if (isUnprotected) {
    console.log("Unprotected route detected, skipping auth check");
    return next();
  }

  // First try JWT authentication
  const authHeader = req.headers.authorization;

  // If JWT is present, try to authenticate with it
  if (authHeader && authHeader.startsWith("Bearer ")) {
    // Extract token (remove 'Bearer ' prefix)
    const token = authHeader.substring(7); // 'Bearer '.length === 7

    console.log("Extracted token:", token && token.substring(0, 20) + "..."); // Debug: Show first part of token

    if (!token || token.trim() === "") {
      console.log("Token is empty after extraction");
    } else {
      try {
        // Verify and decode the token
        const decoded = jwt.verify(
          token,
          process.env.JWT_SECRET || "your-default-secret-key"
        );
        console.log("Token decoded successfully:", decoded); // Debug: Show decoded token

        // Validate client
        const client = await Client.findOne({
          where: {
            uuid: decoded.clientId,
            status: "active",
          },
        });

        if (!client) {
          console.log("Client not found or inactive:", decoded.clientId);
          return res.status(403).json({
            message: "Invalid client",
          });
        }

        // Validate user
        const user = await User.findOne({
          where: {
            uuid: decoded.userId,
            client_id: client.id,
            status: "active",
          },
        });

        if (!user) {
          console.log("User not found or inactive:", decoded.userId);
          return res.status(403).json({
            message: "Invalid user",
          });
        }

        // Authentication successful - attach user and client info to request
        console.log("JWT authentication successful for user:", user.username);

        // Attach decoded information to request
        req.user = {
          userId: decoded.userId,
          clientId: decoded.clientId,
          role: decoded.role,
        };

        // Attach the actual client model to the request
        req.client = client;

        return next();
      } catch (error) {
        console.error("JWT verification error:", error.message);
        // Don't return error yet, try API key authentication next
      }
    }
  } else {
    console.log("No Bearer token found in Authorization header");
  }

  // If JWT authentication failed or wasn't attempted, try API key
  const apiKey = req.headers["x-api-key"];

  if (!apiKey) {
    console.log("No API key found");
    return res.status(401).json({
      message:
        "Authentication required. Please provide a Bearer token or an API key",
    });
  }

  try {
    console.log("Attempting API key authentication with:", apiKey);

    // Find client by UUID (which is the API key)
    const client = await Client.findOne({
      where: {
        uuid: apiKey,
        status: "active",
      },
    });

    if (!client) {
      console.log("Client not found for API key:", apiKey);
      return res.status(403).json({
        message: "Invalid API key",
      });
    }

    console.log(
      "API key authentication successful for client:",
      client.company_name
    );

    // Since there's no specific user, we'll use a system-level "API" role
    // This allows the route handlers to distinguish between user requests and API requests
    req.user = {
      userId: null,
      clientId: client.uuid,
      role: "api",
    };

    // Attach the client model for route handlers that need it
    req.client = client;

    next();
  } catch (error) {
    console.error("API key authentication error:", error.message);
    return res.status(401).json({
      message: "Authentication failed",
      error: process.env.NODE_ENV === "production" ? null : error.message,
    });
  }
};

module.exports = combinedAuthMiddleware;
