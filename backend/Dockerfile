FROM node:20-alpine

WORKDIR /app

# Copy dependencies
COPY package*.json ./
COPY tsconfig.json ./

# Install dependencies
RUN npm ci

# Copy source
COPY src ./src
COPY migrations ./migrations

# Build TypeScript
RUN npm run build

# Install production dependencies only
RUN npm ci --only=production

EXPOSE 3001

CMD ["node", "dist/index.js"]