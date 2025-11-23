# 🥐 BakeryOS - Comprehensive Bakery Management System

![Version](https://img.shields.io/badge/Version-2.0.0-informational)
![Node](https://img.shields.io/badge/Node.js-18+-green)
![MongoDB](https://img.shields.io/badge/MongoDB-6.0+-green)
![React](https://img.shields.io/badge/React-18+-blue)

A fully customizable, feature-rich management system designed for bakeries, cafes, and similar food service businesses. Built with Node.js, Express, MongoDB, and React.

## ✨ Features

### Core Modules

- **📦 Stock Management & Analysis**
  - Raw materials inventory tracking
  - Low stock alerts and reorder points
  - Batch tracking with expiry dates
  - Stock movements and audit trail
  - Waste management
  - Multi-location inventory transfers

- **📝 Recipe Management**
  - Product-to-ingredient linking
  - Automatic cost calculation
  - Recipe scaling
  - Production planning
  - Ingredient availability checking

- **🛒 Order Management (POS)**
  - Walk-in and online orders
  - Multiple payment methods
  - Order status tracking
  - Refunds and returns
  - Delivery management

- **👥 Customer Management (CRM)**
  - Customer profiles
  - Loyalty points program
  - Purchase history
  - Customer segmentation
  - Outstanding balance tracking

- **📊 Accounting**
  - Revenue and expense tracking
  - Category-based reporting
  - Profit/Loss statements
  - Cash flow analysis
  - Daily and monthly reports

- **📄 Invoicing**
  - Invoice generation from orders
  - PDF export
  - Payment tracking
  - Overdue invoice alerts
  - Customizable templates

- **📈 Analytics & Reports**
  - Sales trends and forecasting
  - Top selling products
  - Hourly/daily sales distribution
  - Customer analytics
  - Inventory analytics

- **🏪 Multi-Location Support**
  - Multiple stores/warehouses
  - Location-based reporting
  - Stock transfers

### Additional Features

- 🔐 Role-based access control (Admin, Manager, Cashier, Baker, Viewer)
- 🌙 Dark/Light mode UI
- 📱 Responsive design
- 🔄 Real-time updates
- 📤 Data export capabilities

## 🚀 Quick Start

### Prerequisites

- [Node.js](https://nodejs.org/) v18 or higher
- [MongoDB](https://www.mongodb.com/) v6.0 or higher
- [Docker](https://www.docker.com/) (optional, for database)

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/RafaelMurad/bakeryAPI.git
   cd bakeryAPI
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment**
   ```bash
   cp .env.example .env
   # Edit .env with your settings
   ```

4. **Start MongoDB**
   ```bash
   # Using Docker
   docker-compose up -d

   # Or use your existing MongoDB instance
   ```

5. **Seed the database (optional)**
   ```bash
   npm run seed
   ```

6. **Start the server**
   ```bash
   # Development mode
   npm run dev

   # Production mode
   npm start
   ```

7. **Start the UI (optional)**
   ```bash
   npm run ui:install  # First time only
   npm run ui:dev
   ```

### Default Credentials

After running the seed script:
- **Email:** admin@bakery.com
- **Password:** password123

## 📚 API Documentation

### Base URL
```
http://localhost:3000/api/v1
```

### Authentication
All protected endpoints require a Bearer token:
```
Authorization: Bearer <your-jwt-token>
```

### Main Endpoints

| Module | Endpoint | Description |
|--------|----------|-------------|
| Auth | `POST /auth/login` | User login |
| Auth | `POST /auth/register` | Register new user |
| Inventory | `GET /inventory` | List raw materials |
| Inventory | `POST /inventory/:id/receive` | Receive stock |
| Inventory | `POST /inventory/:id/issue` | Issue stock |
| Products | `GET /products` | List products |
| Products | `POST /products` | Create product |
| Recipes | `GET /recipes` | List recipes |
| Recipes | `POST /recipes/:id/produce` | Start production |
| Orders | `GET /orders` | List orders |
| Orders | `POST /orders` | Create order |
| Orders | `POST /orders/:id/payment` | Process payment |
| Customers | `GET /customers` | List customers |
| Suppliers | `GET /suppliers` | List suppliers |
| Suppliers | `POST /suppliers/purchase-orders` | Create PO |
| Accounting | `GET /accounting/summary` | Financial summary |
| Accounting | `GET /accounting/reports/daily` | Daily report |
| Invoices | `GET /invoices` | List invoices |
| Invoices | `GET /invoices/:id/pdf` | Download PDF |
| Analytics | `GET /analytics/dashboard` | Dashboard data |
| Settings | `GET /settings/categories` | List categories |

### Response Format
```json
{
  "success": true,
  "data": { ... },
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5
  }
}
```

## 🗂️ Project Structure

```
bakeryAPI/
├── src/
│   ├── config/           # Configuration files
│   ├── middleware/       # Express middleware
│   ├── models/           # Database schemas
│   ├── routes/           # API routes
│   ├── services/         # Business logic
│   ├── utils/            # Helper functions
│   ├── scripts/          # CLI scripts
│   ├── app.js           # Express app setup
│   └── index.js         # Entry point
├── client/              # React frontend
│   ├── src/
│   │   ├── components/  # Reusable components
│   │   ├── pages/       # Page components
│   │   ├── context/     # React context
│   │   ├── services/    # API services
│   │   └── styles/      # CSS/Tailwind
│   └── ...
├── docker-compose.yml
├── package.json
└── README.md
```

## 🛠️ Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | 3000 |
| `NODE_ENV` | Environment | development |
| `MONGODB_URI` | MongoDB connection string | mongodb://localhost:27017 |
| `MONGODB_DBNAME` | Database name | bakeryos |
| `JWT_SECRET` | JWT signing secret | (required) |
| `JWT_EXPIRES_IN` | Token expiration | 7d |
| `CORS_ORIGIN` | Allowed origins | * |
| `RATE_LIMIT` | Requests per 15 min | 1000 |
| `LOG_LEVEL` | Logging level | info |

## 🔐 User Roles & Permissions

| Role | Description |
|------|-------------|
| Admin | Full access to all features |
| Manager | Access to most features except user management |
| Cashier | Create orders, view products, basic customer management |
| Baker | View orders, manage inventory |
| Viewer | Read-only access |

## 🧪 Testing

```bash
npm test
```

## 📦 Deployment

### Production Build

```bash
# Build frontend
npm run ui:build

# Start production server
NODE_ENV=production npm start
```

### Docker Deployment

```bash
docker-compose -f docker-compose.prod.yml up -d
```

## 🤝 Contributing

Contributions are welcome! Please read our contributing guidelines before submitting PRs.

## 📝 License

MIT License - see LICENSE file for details.

## 🆘 Support

For issues, bug reports, and feature requests, please visit:
- [GitHub Issues](https://github.com/RafaelMurad/bakeryAPI/issues)

---

Made with ❤️ for bakeries everywhere 🥐
