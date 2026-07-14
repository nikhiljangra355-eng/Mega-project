/* eslint-disable no-console */
/**
 * Seeds an admin user, a demo customer, and a starter catalog.
 * Usage: npm run seed
 */
const mongoose = require('mongoose');
const env = require('../src/config/env');
const User = require('../src/models/user.model');
const Product = require('../src/models/product.model');

const PRODUCTS = [
  { name: 'Mechanical Keyboard TKL', category: 'electronics', brand: 'keychron', price: 749900, stock: 40, description: 'Hot-swappable tenkeyless mechanical keyboard with PBT keycaps and RGB backlight.' },
  { name: 'Wireless Ergonomic Mouse', category: 'electronics', brand: 'logitech', price: 299900, stock: 120, description: 'Vertical ergonomic mouse with 6 programmable buttons and silent clicks.' },
  { name: '27" 4K IPS Monitor', category: 'electronics', brand: 'dell', price: 3299900, stock: 15, description: 'Factory-calibrated 4K IPS panel, USB-C with 90W power delivery.' },
  { name: 'Noise Cancelling Headphones', category: 'audio', brand: 'sony', price: 2499900, stock: 30, description: 'Industry-leading ANC, 30-hour battery, multipoint Bluetooth.' },
  { name: 'USB-C Docking Station', category: 'accessories', brand: 'anker', price: 899900, stock: 60, description: 'Dual HDMI, gigabit ethernet, SD reader, 100W passthrough charging.' },
  { name: 'Laptop Stand Aluminium', category: 'accessories', brand: 'generic', price: 149900, stock: 200, description: 'Height-adjustable aluminium laptop stand for 12-17 inch laptops.' },
  { name: 'Standing Desk 120x60', category: 'furniture', brand: 'flexispot', price: 1999900, stock: 8, description: 'Dual-motor electric standing desk with 4 memory presets.' },
  { name: 'Ergonomic Office Chair', category: 'furniture', brand: 'steelcase', price: 4599900, stock: 5, description: 'Fully adjustable ergonomic chair with lumbar support and 4D armrests.' },
];

function slugify(name) {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function seed() {
  await mongoose.connect(env.mongoUri);
  console.log('Connected to', env.mongoUri);

  const admin = await User.findOneAndUpdate(
    { email: 'admin@shopsphere.dev' },
    { $setOnInsert: { name: 'Admin', email: 'admin@shopsphere.dev', role: 'admin' } },
    { upsert: true, new: true }
  );
  // Set password via save() so the pre-save hash hook runs.
  admin.password = 'Admin1234';
  admin.role = 'admin';
  await admin.save();

  const demo = await User.findOne({ email: 'demo@shopsphere.dev' });
  if (!demo) await User.create({ name: 'Demo User', email: 'demo@shopsphere.dev', password: 'Demo1234' });

  for (const p of PRODUCTS) {
    await Product.findOneAndUpdate(
      { slug: slugify(p.name) },
      { ...p, slug: slugify(p.name), createdBy: admin._id },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  console.log(`Seeded ${PRODUCTS.length} products.`);
  console.log('Admin login: admin@shopsphere.dev / Admin1234');
  console.log('Demo login:  demo@shopsphere.dev / Demo1234');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
