const express = require('express');
const app = express();
const path = require('path');
const mysql = require('mysql2');
const session = require('express-session');
const bcrypt = require('bcrypt');
const multer = require('multer');
const xlsx = require('xlsx');
const upload = multer({ dest: 'uploads/' });

// Configuración para subir imágenes de productos
const storageProductos = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'public/images/')
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'producto-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const uploadProducto = multer({ storage: storageProductos });

require('dotenv').config();
const port = process.env.PORT || 3000;

app.use(session({
  secret: 'secretKey_tienda_ropa_2024',
  resave: false,
  saveUninitialized: false,
}));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

const connection = mysql.createConnection({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME
});

connection.connect(err => {
  if (err) {
    console.error('Error al conectar con la base de datos:', err);
    return;
  }
  console.log('Conexión exitosa a la base de datos');
});

function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.redirect('/login.html');
  }
  next();
}

function requireRole(roles) {
  return (req, res, next) => {
    if (req.session.user && roles.includes(req.session.user.rol)) {
      next();
    } else {
      res.status(403).send('Acceso denegado');
    }
  };
}

app.use(express.static(path.join(__dirname, 'public')));

// ============================================
// RUTAS DE AUTENTICACIÓN
// ============================================

app.post('/registro', async (req, res) => {
  const { nombre, correo, password } = req.body;

  connection.query('SELECT * FROM usuarios WHERE correo = ?', [correo], async (err, results) => {
    if (err) {
      return res.send(`
        <html><head><link rel="stylesheet" href="/styles.css"></head><body>
          <div class="container"><h1>Error al registrar usuario</h1>
          <button onclick="window.location.href='/registro.html'">Volver</button></div>
        </body></html>
      `);
    }

    if (results.length > 0) {
      return res.send(`
        <html><head><link rel="stylesheet" href="/styles.css"></head><body>
          <div class="container"><h1>El correo ya está registrado</h1>
          <button onclick="window.location.href='/registro.html'">Volver</button></div>
        </body></html>
      `);
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const query = 'INSERT INTO usuarios (nombre, correo, password_hash, rol) VALUES (?, ?, ?, "CLIENTE")';
    connection.query(query, [nombre, correo, hashedPassword], (err) => {
      if (err) {
        return res.send(`
          <html><head><link rel="stylesheet" href="/styles.css"></head><body>
            <div class="container"><h1>Error al crear usuario</h1>
            <button onclick="window.location.href='/registro.html'">Volver</button></div>
          </body></html>
        `);
      }

      res.send(`
        <html><head><link rel="stylesheet" href="/styles.css"></head><body>
          <div class="container"><h1>¡Registro exitoso!</h1>
          <button onclick="window.location.href='/login.html'">Ir a Iniciar Sesión</button></div>
        </body></html>
      `);
    });
  });
});

app.post('/login', (req, res) => {
  const { correo, password } = req.body;

  connection.query('SELECT * FROM usuarios WHERE correo = ?', [correo], async (err, results) => {
    if (err) {
      return res.send('Error al iniciar sesión');
    }

    if (results.length === 0) {
      return res.send(`
        <html><head><link rel="stylesheet" href="/styles.css"></head><body>
          <div class="container"><h1>Usuario no encontrado</h1>
          <button onclick="window.location.href='/login.html'">Volver</button></div>
        </body></html>
      `);
    }

    const user = results[0];
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    
    if (!isPasswordValid) {
      return res.send(`
        <html><head><link rel="stylesheet" href="/styles.css"></head><body>
          <div class="container"><h1>Contraseña incorrecta</h1>
          <button onclick="window.location.href='/login.html'">Volver</button></div>
        </body></html>
      `);
    }

    req.session.user = {
      id: user.id,
      nombre: user.nombre,
      correo: user.correo,
      rol: user.rol
    };

    res.redirect('/');
  });
});

app.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/login.html');
});

app.get('/usuario-actual', requireLogin, (req, res) => {
  res.json({
    nombre: req.session.user.nombre,
    correo: req.session.user.correo,
    rol: req.session.user.rol
  });
});

// ============================================
// PÁGINA PRINCIPAL - DIFERENCIADA
// ============================================

app.get('/', requireLogin, (req, res) => {
  const rol = req.session.user.rol;
  
  if (rol === 'ADMIN' || rol === 'DUEÑO') {
    res.send(`
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8">
        <title>Panel de Administración</title>
        <link rel="stylesheet" href="/styles.css">
      </head>
      <body>
        <nav>
          <h2>PANEL DE ADMINISTRACIÓN</h2>
          <div id="user-info"></div>
          <a href="/logout">Cerrar Sesión</a>
        </nav>
        
        <div class="container">
          <h1>Panel de Administración</h1>
          
          <div class="menu">
            <a href="/ver-inventario" class="btn">Ver Inventario Completo</a>
            <a href="/agregar-ropa.html" class="btn">Agregar Nuevo Producto</a>
            <a href="/agregar-stock.html" class="btn">Agregar Stock</a>
            <a href="/eliminar.html" class="btn">Eliminar Productos/Stock</a>
            <a href="/ver-pedidos" class="btn">Ver Pedidos</a>
            <a href="/archivos.html" class="btn">📁 Importar/Exportar</a>
            <a href="/reportes" class="btn">📊 Reportes Avanzados</a>
            <a href="/buscar.html" class="btn">🔍 Buscar Productos</a>
          </div>
        </div>

        <script>
          fetch('/usuario-actual')
            .then(res => res.json())
            .then(data => {
              document.getElementById('user-info').innerHTML = \`<span>\${data.nombre} [\${data.rol}]</span>\`;
            });
        </script>
      </body>
      </html>
    `);
  } else {
    res.send(`
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8">
        <title>Tienda de Ropa</title>
        <link rel="stylesheet" href="/styles.css">
      </head>
      <body>
        <nav>
          <h2>TIENDA DE ROPA</h2>
          <div id="user-info"></div>
          <a href="/logout">Cerrar Sesión</a>
        </nav>
        
        <div class="container">
          <h1>Bienvenido a la Tienda</h1>
          
          <div class="menu">
            <a href="/ver-ropa" class="btn">Ver Catálogo</a>
            <a href="/ver-carrito" class="btn">🛒 Mi Carrito</a>
          </div>
        </div>

        <script>
          fetch('/usuario-actual')
            .then(res => res.json())
            .then(data => {
              document.getElementById('user-info').innerHTML = \`<span>\${data.nombre} [\${data.rol}]</span>\`;
            });
        </script>
      </body>
      </html>
    `);
  }
});

// ============================================
// GESTIÓN DE PRODUCTOS (ADMIN/DUEÑO)
// ============================================

app.post('/agregar-ropa', requireLogin, requireRole(['ADMIN', 'DUEÑO']), uploadProducto.single('imagen'), (req, res) => {
  const { nombre, categoria, precio, coleccion_id } = req.body;
  const imagen_url = req.file ? `/images/${req.file.filename}` : null;

  const query = 'INSERT INTO ropa (nombre, categoria, precio, imagen_url, coleccion_id) VALUES (?, ?, ?, ?, ?)';
  
  connection.query(query, [nombre, categoria, precio, imagen_url, coleccion_id || null], (err) => {
    if (err) {
      return res.send(`
        <html><head><link rel="stylesheet" href="/styles.css"></head><body>
          <div class="container"><h1>Error al agregar producto</h1>
          <button onclick="window.location.href='/'">Volver</button></div>
        </body></html>
      `);
    }

    res.send(`
      <html><head><link rel="stylesheet" href="/styles.css"></head><body>
        <div class="container">
          <h1>¡Producto agregado exitosamente!</h1>
          ${imagen_url ? `<img src="${imagen_url}" style="max-width: 300px; margin: 20px 0; border: 2px solid #00ff00;">` : ''}
          <p>Ahora puedes agregar stock con diferentes tallas.</p>
          <button onclick="window.location.href='/agregar-stock.html'">Agregar Stock</button>
          <button onclick="window.location.href='/'">Volver al Panel</button>
        </div>
      </body></html>
    `);
  });
});

app.get('/ver-inventario', requireLogin, requireRole(['ADMIN', 'DUEÑO']), (req, res) => {
  const query = `
    SELECT r.id, r.nombre, r.categoria, r.precio, r.coleccion_id, r.imagen_url,
           i.talla, i.stock
    FROM ropa r
    LEFT JOIN inventario_tallas i ON r.id = i.ropa_id
    ORDER BY r.id, i.talla
  `;
  
  connection.query(query, (err, results) => {
    if (err) {
      return res.send('Error al obtener el inventario.');
    }

    let html = `
      <html><head><link rel="stylesheet" href="/styles.css"></head><body>
        <nav><h2>INVENTARIO COMPLETO</h2><a href="/">Volver al Panel</a></nav>
        <div class="container"><h1>Inventario por Tallas</h1><table>
          <thead><tr>
            <th>ID</th><th>Imagen</th><th>Producto</th><th>Categoría</th>
            <th>Precio</th><th>Talla</th><th>Stock</th>
          </tr></thead><tbody>`;

    results.forEach(item => {
      const imgHtml = item.imagen_url 
        ? `<img src="${item.imagen_url}" style="width:50px; height:50px; object-fit:cover;">` 
        : 'Sin img';
      
      html += `<tr>
        <td>${item.id}</td>
        <td>${imgHtml}</td>
        <td>${item.nombre}</td>
        <td>${item.categoria}</td>
        <td>$${item.precio}</td>
        <td>${item.talla || 'Sin stock'}</td>
        <td>${item.stock || 0}</td></tr>`;
    });

    html += `</tbody></table><button onclick="window.location.href='/'">Volver</button></div></body></html>`;
    res.send(html);
  });
});

app.get('/api/ropa', requireLogin, requireRole(['ADMIN', 'DUEÑO']), (req, res) => {
  connection.query('SELECT id, nombre, categoria FROM ropa ORDER BY nombre', (err, results) => {
    if (err) {
      return res.json({ error: 'Error al obtener ropa' });
    }
    res.json(results);
  });
});

app.get('/api/stock-tallas/:ropa_id', requireLogin, requireRole(['ADMIN', 'DUEÑO']), (req, res) => {
  connection.query('SELECT talla, stock FROM inventario_tallas WHERE ropa_id = ?', 
    [req.params.ropa_id], (err, results) => {
    if (err) {
      return res.json({ error: 'Error al obtener stock' });
    }
    res.json(results);
  });
});

// API: Búsqueda en tiempo real
app.get('/api/buscar-productos', requireLogin, (req, res) => {
  const query = req.query.q;

  if (!query || query.length < 2) {
    return res.json([]);
  }

  // Subconsulta para obtener stock total
  const sql = `
    SELECT r.id, r.nombre, r.categoria, r.precio,
           (SELECT SUM(stock) FROM inventario_tallas WHERE ropa_id = r.id) as stock_total
    FROM ropa r
    WHERE r.nombre LIKE ?
    ORDER BY r.nombre
    LIMIT 10
  `;

  connection.query(sql, [`%${query}%`], (err, results) => {
    if (err) {
      return res.json([]);
    }
    res.json(results);
  });
});

app.post('/agregar-stock', requireLogin, requireRole(['ADMIN', 'DUEÑO']), (req, res) => {
  const { ropa_id, talla, cantidad } = req.body;

  const query = `
    INSERT INTO inventario_tallas (ropa_id, talla, stock) 
    VALUES (?, ?, ?)
    ON DUPLICATE KEY UPDATE stock = stock + ?
  `;
  
  connection.query(query, [parseInt(ropa_id), talla, parseInt(cantidad), parseInt(cantidad)], (err) => {
    if (err) {
      return res.send(`
        <html><head><link rel="stylesheet" href="/styles.css"></head><body>
          <div class="container"><h1>Error al agregar stock</h1>
          <button onclick="window.location.href='/'">Volver</button></div>
        </body></html>
      `);
    }

    res.send(`
      <html><head><link rel="stylesheet" href="/styles.css"></head><body>
        <div class="container"><h1>¡Stock agregado exitosamente!</h1>
        <p>Se agregaron ${cantidad} unidades en talla ${talla}.</p>
        <button onclick="window.location.href='/agregar-stock.html'">Agregar Más Stock</button>
        <button onclick="window.location.href='/'">Volver al Panel</button></div>
      </body></html>
    `);
  });
});

app.post('/eliminar-producto', requireLogin, requireRole(['ADMIN', 'DUEÑO']), (req, res) => {
  const { ropa_id } = req.body;

  connection.query('DELETE FROM ropa WHERE id = ?', [parseInt(ropa_id)], (err, result) => {
    if (err || result.affectedRows === 0) {
      return res.send(`
        <html><head><link rel="stylesheet" href="/styles.css"></head><body>
          <div class="container"><h1>Error al eliminar producto</h1>
          <button onclick="window.location.href='/eliminar.html'">Volver</button></div>
        </body></html>
      `);
    }

    res.send(`
      <html><head><link rel="stylesheet" href="/styles.css"></head><body>
        <div class="container"><h1>¡Producto eliminado exitosamente!</h1>
        <p>El producto y todo su stock han sido eliminados.</p>
        <button onclick="window.location.href='/eliminar.html'">Eliminar Más</button>
        <button onclick="window.location.href='/'">Volver al Panel</button></div>
      </body></html>
    `);
  });
});

app.post('/eliminar-stock', requireLogin, requireRole(['ADMIN', 'DUEÑO']), (req, res) => {
  const { ropa_id, talla } = req.body;

  connection.query('DELETE FROM inventario_tallas WHERE ropa_id = ? AND talla = ?', 
    [parseInt(ropa_id), talla], (err, result) => {
    if (err || result.affectedRows === 0) {
      return res.send(`
        <html><head><link rel="stylesheet" href="/styles.css"></head><body>
          <div class="container"><h1>Error al eliminar stock</h1>
          <button onclick="window.location.href='/eliminar.html'">Volver</button></div>
        </body></html>
      `);
    }

    res.send(`
      <html><head><link rel="stylesheet" href="/styles.css"></head><body>
        <div class="container"><h1>¡Stock eliminado exitosamente!</h1>
        <p>Se eliminó el stock de la talla ${talla}.</p>
        <button onclick="window.location.href='/eliminar.html'">Eliminar Más</button>
        <button onclick="window.location.href='/'">Volver al Panel</button></div>
      </body></html>
    `);
  });
});

// ============================================
// CATÁLOGO Y CARRITO (CLIENTES)
// ============================================

app.get('/ver-ropa', requireLogin, (req, res) => {
  connection.query('SELECT * FROM ropa', (err, results) => {
    if (err) {
      return res.send('Error al obtener el catálogo.');
    }

    let html = `
      <html><head>
        <link rel="stylesheet" href="/styles.css">
        <style>
          .producto-card {
            border: 2px solid #00ff00;
            padding: 20px;
            margin-bottom: 20px;
          }
          .tallas-selector {
            display: flex;
            gap: 10px;
            flex-wrap: wrap;
            margin: 15px 0;
          }
          .talla-btn {
            padding: 10px 20px;
            background: #000;
            border: 2px solid #00ff00;
            color: #00ff00;
            cursor: pointer;
            font-family: 'Courier New', monospace;
            font-size: 16px;
          }
          .talla-btn:hover {
            background: #00ff00;
            color: #000;
          }
          .talla-btn.selected {
            background: #00ff00;
            color: #000;
            font-weight: bold;
          }
          .add-to-cart {
            display: none;
            margin-top: 15px;
          }
          .add-to-cart.visible {
            display: block;
          }
        </style>
      </head><body>
        <nav>
          <h2>CATÁLOGO</h2>
          <a href="/ver-carrito" style="margin-right: 20px;">🛒 Ver Carrito</a>
          <a href="/">Volver</a>
        </nav>
        <div class="container">
          <h1>Catálogo de Ropa</h1>`;

    results.forEach(item => {
      const imgSrc = item.imagen_url || '/images/placeholder.png';
      html += `
        <div class="producto-card" id="producto-${item.id}">
          <img src="${imgSrc}" 
               onerror="this.src='/images/placeholder.png'; this.onerror=null;" 
               style="max-width: 100%; height: 250px; object-fit: cover; margin-bottom: 15px; border: 1px solid #00ff00;">
          <h2>${item.nombre}</h2>
          <p>Categoría: ${item.categoria}</p>
          <p>Precio: $${item.precio}</p>
          <p style="color: #00ff00;">Seleccionar Talla:</p>
          <div class="tallas-selector" id="tallas-${item.id}">
            <p style="color: #00ff00;">Cargando tallas...</p>
          </div>
          <div class="add-to-cart" id="cart-${item.id}">
            <button onclick="agregarAlCarrito(${item.id}, '${item.nombre.replace(/'/g, "\\'")}')">Agregar al Carrito</button>
          </div>
        </div>`;
    });

    html += `
          <button onclick="window.location.href='/'">Volver</button>
        </div>
        
        <script>
          let selectedTallas = {};
          
          // Cargar tallas para cada producto
          ${results.map(item => `
            fetch('/api/tallas-disponibles/${item.id}')
              .then(r => r.json())
              .then(tallas => {
                const container = document.getElementById('tallas-${item.id}');
                if (tallas.length === 0) {
                  container.innerHTML = '<p style="color:#ff0000;">Sin stock disponible</p>';
                } else {
                  container.innerHTML = '';
                  tallas.forEach(t => {
                    const btn = document.createElement('button');
                    btn.className = 'talla-btn';
                    btn.textContent = t.talla;
                    btn.onclick = () => seleccionarTalla(${item.id}, t.talla, btn);
                    container.appendChild(btn);
                  });
                }
              });
          `).join('\n')}
          
          function seleccionarTalla(ropaId, talla, btn) {
            // Deseleccionar otras tallas del mismo producto
            const container = document.getElementById('tallas-' + ropaId);
            container.querySelectorAll('.talla-btn').forEach(b => b.classList.remove('selected'));
            
            // Seleccionar esta talla
            btn.classList.add('selected');
            selectedTallas[ropaId] = talla;
            
            // Mostrar botón de agregar al carrito
            document.getElementById('cart-' + ropaId).classList.add('visible');
          }
          
          function agregarAlCarrito(ropaId, nombre) {
            const talla = selectedTallas[ropaId];
            if (!talla) {
              alert('Por favor selecciona una talla');
              return;
            }
            
            fetch('/agregar-al-carrito', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ropa_id: ropaId, talla: talla })
            })
            .then(r => r.json())
            .then(data => {
              if (data.success) {
                alert('¡Agregado al carrito!');
              } else {
                alert('Error: ' + data.message);
              }
            });
          }
        </script>
      </body></html>`;

    res.send(html);
  });
});

app.get('/api/tallas-disponibles/:ropa_id', requireLogin, (req, res) => {
  connection.query('SELECT talla FROM inventario_tallas WHERE ropa_id = ? AND stock > 0', 
    [req.params.ropa_id], (err, results) => {
    if (err) {
      return res.json({ error: 'Error' });
    }
    res.json(results);
  });
});

// ============================================
// SISTEMA DE CARRITO
// ============================================

app.post('/agregar-al-carrito', requireLogin, (req, res) => {
  const { ropa_id, talla } = req.body;
  const usuario_id = req.session.user.id;

  // Verificar que hay stock disponible
  connection.query('SELECT stock FROM inventario_tallas WHERE ropa_id = ? AND talla = ?',
    [ropa_id, talla], (err, stockResults) => {
    if (err || stockResults.length === 0 || stockResults[0].stock <= 0) {
      return res.json({ success: false, message: 'No hay stock disponible' });
    }

    // Obtener o crear carrito del usuario
    connection.query('SELECT id FROM carritos WHERE usuario_id = ?', [usuario_id], (err, carritoResults) => {
      if (carritoResults.length === 0) {
        // Crear nuevo carrito
        connection.query('INSERT INTO carritos (usuario_id) VALUES (?)', [usuario_id], (err, result) => {
          if (err) return res.json({ success: false, message: 'Error al crear carrito' });
          agregarItem(result.insertId);
        });
      } else {
        agregarItem(carritoResults[0].id);
      }

      function agregarItem(carritoId) {
        const query = `
          INSERT INTO carrito_items (carrito_id, ropa_id, talla, cantidad) 
          VALUES (?, ?, ?, 1)
          ON DUPLICATE KEY UPDATE cantidad = cantidad + 1
        `;
        
        connection.query(query, [carritoId, ropa_id, talla], (err) => {
          if (err) return res.json({ success: false, message: 'Error al agregar' });
          res.json({ success: true });
        });
      }
    });
  });
});

app.get('/ver-carrito', requireLogin, (req, res) => {
  const usuario_id = req.session.user.id;

  const query = `
    SELECT ci.id, ci.cantidad, ci.talla, r.nombre, r.precio, r.imagen_url,
           (r.precio * ci.cantidad) as subtotal
    FROM carrito_items ci
    INNER JOIN carritos c ON ci.carrito_id = c.id
    INNER JOIN ropa r ON ci.ropa_id = r.id
    WHERE c.usuario_id = ?
  `;

  connection.query(query, [usuario_id], (err, items) => {
    if (err) {
      return res.send('Error al obtener el carrito.');
    }

    const total = items.reduce((sum, item) => sum + parseFloat(item.subtotal), 0);

    let html = `
      <html><head><link rel="stylesheet" href="/styles.css"></head><body>
        <nav>
          <h2>MI CARRITO</h2>
          <a href="/ver-ropa">Seguir Comprando</a>
          <a href="/">Inicio</a>
        </nav>
        <div class="container">
          <h1>Mi Carrito de Compras</h1>`;

    if (items.length === 0) {
      html += `
          <p style="color: #00ff00; font-size: 18px; margin: 40px 0;">Tu carrito está vacío</p>
          <button onclick="window.location.href='/ver-ropa'">Ver Catálogo</button>`;
    } else {
      html += `
          <table>
            <thead>
              <tr>
                <th>Imagen</th>
                <th>Producto</th>
                <th>Talla</th>
                <th>Precio</th>
                <th>Cantidad</th>
                <th>Subtotal</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>`;

      items.forEach(item => {
        const imgSrc = item.imagen_url || '/images/placeholder.png';
        html += `
              <tr>
                <td><img src="${imgSrc}" onerror="this.src='/images/placeholder.png'" style="width:50px; height:50px; object-fit:cover;"></td>
                <td>${item.nombre}</td>
                <td>${item.talla}</td>
                <td>$${item.precio}</td>
                <td>${item.cantidad}</td>
                <td>$${item.subtotal}</td>
                <td>
                  <form action="/eliminar-del-carrito" method="POST" style="margin:0;">
                    <input type="hidden" name="item_id" value="${item.id}">
                    <button type="submit" style="background:#cc0000; padding:5px 10px;">Eliminar</button>
                  </form>
                </td>
              </tr>`;
      });

      html += `
            </tbody>
            <tfoot>
              <tr>
                <td colspan="5" style="text-align:right; font-weight:bold;">TOTAL:</td>
                <td style="font-weight:bold; font-size:20px;">$${total.toFixed(2)}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
          <div style="margin-top: 30px; display: flex; gap: 15px;">
            <button onclick="window.location.href='/ver-ropa'">Seguir Comprando</button>
            <button onclick="window.location.href='/pagar'" style="background:#006600;">Proceder al Pago</button>
          </div>`;
    }

    html += `
        </div>
      </body></html>`;

    res.send(html);
  });
});

app.post('/eliminar-del-carrito', requireLogin, (req, res) => {
  const { item_id } = req.body;
  const usuario_id = req.session.user.id;

  const query = `
    DELETE ci FROM carrito_items ci
    INNER JOIN carritos c ON ci.carrito_id = c.id
    WHERE ci.id = ? AND c.usuario_id = ?
  `;

  connection.query(query, [item_id, usuario_id], (err) => {
    if (err) {
      return res.send('Error al eliminar item');
    }
    res.redirect('/ver-carrito');
  });
});

// ============================================
// SISTEMA DE PAGO Y PEDIDOS
// ============================================

// Formulario de pago
app.get('/pagar', requireLogin, (req, res) => {
  const usuario_id = req.session.user.id;

  // Verificar que el carrito no esté vacío
  const query = `
    SELECT ci.cantidad, ci.talla, r.nombre, r.precio,
           (r.precio * ci.cantidad) as subtotal
    FROM carrito_items ci
    INNER JOIN carritos c ON ci.carrito_id = c.id
    INNER JOIN ropa r ON ci.ropa_id = r.id
    WHERE c.usuario_id = ?
  `;

  connection.query(query, [usuario_id], (err, items) => {
    if (err || items.length === 0) {
      return res.send(`
        <html><head><link rel="stylesheet" href="/styles.css"></head><body>
          <div class="container">
            <h1>Carrito Vacío</h1>
            <p>No hay productos en tu carrito.</p>
            <button onclick="window.location.href='/ver-ropa'">Ver Catálogo</button>
          </div>
        </body></html>
      `);
    }

    const total = items.reduce((sum, item) => sum + parseFloat(item.subtotal), 0);

    let html = `
      <html><head><link rel="stylesheet" href="/styles.css"></head><body>
        <nav>
          <h2>PROCESAR PAGO</h2>
          <a href="/ver-carrito">Volver al Carrito</a>
        </nav>
        <div class="container">
          <h1>Datos de Envío</h1>
          
          <div style="border: 2px solid #00ff00; padding: 20px; margin-bottom: 30px;">
            <h2>Resumen del Pedido</h2>
            <table style="width: 100%;">`;

    items.forEach(item => {
      html += `
              <tr>
                <td>${item.nombre} (${item.talla})</td>
                <td>x${item.cantidad}</td>
                <td>$${item.subtotal}</td>
              </tr>`;
    });

    html += `
              <tr style="border-top: 2px solid #00ff00;">
                <td colspan="2"><strong>TOTAL:</strong></td>
                <td><strong style="font-size: 20px;">$${total.toFixed(2)}</strong></td>
              </tr>
            </table>
          </div>

          <form action="/procesar-pago" method="POST">
            <label for="nombre_completo">Nombre Completo:</label>
            <input type="text" id="nombre_completo" name="nombre_completo" required>
            
            <label for="telefono">Teléfono:</label>
            <input type="tel" id="telefono" name="telefono" required>
            
            <label for="direccion">Dirección Completa:</label>
            <textarea id="direccion" name="direccion" rows="3" required style="font-family: 'Courier New', monospace; padding: 12px; border: 2px solid #00ff00; background: #000; color: #00ff00; font-size: 16px; resize: vertical;"></textarea>
            
            <label for="ciudad">Ciudad:</label>
            <input type="text" id="ciudad" name="ciudad" required>
            
            <label for="codigo_postal">Código Postal:</label>
            <input type="text" id="codigo_postal" name="codigo_postal" required>
            
            <button type="submit" style="background: #006600; margin-top: 30px;">Confirmar Pedido</button>
          </form>
        </div>
      </body></html>`;

    res.send(html);
  });
});

// Procesar pago
app.post('/procesar-pago', requireLogin, (req, res) => {
  const { nombre_completo, telefono, direccion, ciudad, codigo_postal } = req.body;
  const usuario_id = req.session.user.id;

  // Obtener items del carrito
  const queryCarrito = `
    SELECT ci.id as carrito_item_id, ci.ropa_id, ci.cantidad, ci.talla, 
           r.nombre, r.precio, (r.precio * ci.cantidad) as subtotal
    FROM carrito_items ci
    INNER JOIN carritos c ON ci.carrito_id = c.id
    INNER JOIN ropa r ON ci.ropa_id = r.id
    WHERE c.usuario_id = ?
  `;

  connection.query(queryCarrito, [usuario_id], (err, items) => {
    if (err || items.length === 0) {
      return res.send('Error: Carrito vacío');
    }

    const total = items.reduce((sum, item) => sum + parseFloat(item.subtotal), 0);

    // Iniciar transacción
    connection.beginTransaction((err) => {
      if (err) return res.send('Error al procesar pedido');

      // 1. Crear pedido
      const queryPedido = `
        INSERT INTO pedidos (usuario_id, nombre_completo, telefono, direccion, ciudad, codigo_postal, total)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `;

      connection.query(queryPedido, [usuario_id, nombre_completo, telefono, direccion, ciudad, codigo_postal, total], 
        (err, result) => {
        if (err) {
          return connection.rollback(() => {
            res.send('Error al crear pedido');
          });
        }

        const pedido_id = result.insertId;
        let procesados = 0;
        let hayError = false;

        // 2. Insertar items del pedido y actualizar stock
        items.forEach((item, index) => {
          // Insertar item del pedido
          const queryItem = `
            INSERT INTO pedido_items (pedido_id, ropa_id, nombre_producto, talla, cantidad, precio_unitario, subtotal)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `;

          connection.query(queryItem, 
            [pedido_id, item.ropa_id, item.nombre, item.talla, item.cantidad, item.precio, item.subtotal],
            (err) => {
            if (err) {
              hayError = true;
              return connection.rollback(() => {
                res.send('Error al guardar items del pedido');
              });
            }

            // Actualizar stock
            const queryStock = `
              UPDATE inventario_tallas 
              SET stock = stock - ? 
              WHERE ropa_id = ? AND talla = ?
            `;

            connection.query(queryStock, [item.cantidad, item.ropa_id, item.talla], (err) => {
              if (err) {
                hayError = true;
                return connection.rollback(() => {
                  res.send('Error al actualizar stock');
                });
              }

              procesados++;

              // Si todos los items fueron procesados
              if (procesados === items.length && !hayError) {
                // 3. Vaciar carrito
                const queryVaciar = 'DELETE FROM carrito_items WHERE carrito_id IN (SELECT id FROM carritos WHERE usuario_id = ?)';
                
                connection.query(queryVaciar, [usuario_id], (err) => {
                  if (err) {
                    return connection.rollback(() => {
                      res.send('Error al vaciar carrito');
                    });
                  }

                  // Commit de la transacción
                  connection.commit((err) => {
                    if (err) {
                      return connection.rollback(() => {
                        res.send('Error al confirmar pedido');
                      });
                    }

                    // Pedido exitoso
                    res.send(`
                      <html><head><link rel="stylesheet" href="/styles.css"></head><body>
                        <div class="container" style="text-align: center;">
                          <h1 style="color: #00ff00; font-size: 36px; margin: 40px 0;">¡Compra Exitosa!</h1>
                          <p style="font-size: 20px; margin: 20px 0;">Tu pedido #${pedido_id} ha sido procesado</p>
                          <p style="font-size: 18px; color: #00ff00;">Entrega inmediata</p>
                          <div style="border: 2px solid #00ff00; padding: 20px; margin: 30px 0; text-align: left;">
                            <h2>Detalles del Pedido</h2>
                            <p><strong>Nombre:</strong> ${nombre_completo}</p>
                            <p><strong>Teléfono:</strong> ${telefono}</p>
                            <p><strong>Dirección:</strong> ${direccion}</p>
                            <p><strong>Ciudad:</strong> ${ciudad}</p>
                            <p><strong>CP:</strong> ${codigo_postal}</p>
                            <p><strong>Total:</strong> $${total.toFixed(2)}</p>
                          </div>
                          <button onclick="window.location.href='/'">Volver al Inicio</button>
                        </div>
                      </body></html>
                    `);
                  });
                });
              }
            });
          });
        });
      });
    });
  });
});

// Ver pedidos (Admin/Dueño)
app.get('/ver-pedidos', requireLogin, requireRole(['ADMIN', 'DUEÑO']), (req, res) => {
  const query = `
    SELECT p.id, p.nombre_completo, p.telefono, p.direccion, p.ciudad, 
           p.codigo_postal, p.total, p.fecha_pedido, u.nombre as usuario_nombre
    FROM pedidos p
    INNER JOIN usuarios u ON p.usuario_id = u.id
    ORDER BY p.fecha_pedido DESC
  `;

  connection.query(query, (err, pedidos) => {
    if (err) {
      return res.send('Error al obtener pedidos');
    }

    let html = `
      <html><head><link rel="stylesheet" href="/styles.css"></head><body>
        <nav>
          <h2>LISTA DE PEDIDOS</h2>
          <a href="/">Volver al Panel</a>
        </nav>
        <div class="container">
          <h1>Pedidos Realizados</h1>`;

    if (pedidos.length === 0) {
      html += '<p style="color: #00ff00;">No hay pedidos registrados.</p>';
    } else {
      pedidos.forEach(pedido => {
        html += `
          <div style="border: 2px solid #00ff00; padding: 20px; margin-bottom: 20px;">
            <h2>Pedido #${pedido.id}</h2>
            <p><strong>Cliente:</strong> ${pedido.usuario_nombre}</p>
            <p><strong>Nombre:</strong> ${pedido.nombre_completo}</p>
            <p><strong>Teléfono:</strong> ${pedido.telefono}</p>
            <p><strong>Dirección:</strong> ${pedido.direccion}, ${pedido.ciudad}, CP: ${pedido.codigo_postal}</p>
            <p><strong>Total:</strong> $${pedido.total}</p>
            <p><strong>Fecha:</strong> ${new Date(pedido.fecha_pedido).toLocaleString('es-MX')}</p>
            <button onclick="verDetalle(${pedido.id})">Ver Productos</button>
          </div>`;
      });

      html += `
        <div id="modal-detalle" style="display:none; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.9); z-index:1000;">
          <div style="background:#000; border:2px solid #00ff00; padding:30px; margin:100px auto; max-width:600px;">
            <h2 id="modal-titulo"></h2>
            <div id="modal-contenido"></div>
            <button onclick="document.getElementById('modal-detalle').style.display='none'">Cerrar</button>
          </div>
        </div>
        
        <script>
          function verDetalle(pedidoId) {
            fetch('/api/pedido-detalle/' + pedidoId)
              .then(r => r.json())
              .then(items => {
                document.getElementById('modal-titulo').textContent = 'Productos del Pedido #' + pedidoId;
                let html = '<table style="width:100%; margin-top:20px;"><tr><th>Producto</th><th>Talla</th><th>Cant</th><th>Precio</th><th>Subtotal</th></tr>';
                items.forEach(i => {
                  html += \`<tr><td>\${i.nombre_producto}</td><td>\${i.talla}</td><td>\${i.cantidad}</td><td>$\${i.precio_unitario}</td><td>$\${i.subtotal}</td></tr>\`;
                });
                html += '</table>';
                document.getElementById('modal-contenido').innerHTML = html;
                document.getElementById('modal-detalle').style.display = 'block';
              });
          }
        </script>`;
    }

    html += `
          <button onclick="window.location.href='/'">Volver</button>
        </div>
      </body></html>`;

    res.send(html);
  });
});

// API: Detalle de pedido
app.get('/api/pedido-detalle/:pedido_id', requireLogin, requireRole(['ADMIN', 'DUEÑO']), (req, res) => {
  connection.query('SELECT * FROM pedido_items WHERE pedido_id = ?', [req.params.pedido_id], (err, results) => {
    if (err) return res.json({ error: 'Error' });
    res.json(results);
  });
});

// ============================================
// IMPORTAR/EXPORTAR ARCHIVOS
// ============================================

// Subir Excel para actualizar stock
app.post('/subir-stock-excel', requireLogin, requireRole(['ADMIN', 'DUEÑO']), upload.single('excelFile'), (req, res) => {
  if (!req.file) {
    return res.send(`
      <html><head><link rel="stylesheet" href="/styles.css"></head><body>
        <div class="container"><h1>Error: No se subió ningún archivo</h1>
        <button onclick="window.location.href='/archivos.html'">Volver</button></div>
      </body></html>
    `);
  }

  const filePath = req.file.path;
  const workbook = xlsx.readFile(filePath);
  const sheetName = workbook.SheetNames[0];
  const data = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName]);

  let procesados = 0;
  let errores = 0;

  if (data.length === 0) {
    return res.send(`
      <html><head><link rel="stylesheet" href="/styles.css"></head><body>
        <div class="container"><h1>Error: El archivo está vacío</h1>
        <button onclick="window.location.href='/archivos.html'">Volver</button></div>
      </body></html>
    `);
  }

  // Procesar cada fila del Excel
  data.forEach((row, index) => {
    const { ropa_id, talla, stock } = row;

    if (!ropa_id || !talla || stock === undefined) {
      errores++;
      if (index === data.length - 1) finalizarProceso();
      return;
    }

    // Actualizar stock (usando INSERT con ON DUPLICATE KEY UPDATE)
    const query = `
      INSERT INTO inventario_tallas (ropa_id, talla, stock) 
      VALUES (?, ?, ?)
      ON DUPLICATE KEY UPDATE stock = ?
    `;

    connection.query(query, [parseInt(ropa_id), talla.toUpperCase(), parseInt(stock), parseInt(stock)], (err) => {
      if (err) {
        errores++;
      } else {
        procesados++;
      }

      // Si es el último registro, mostrar resultado
      if (index === data.length - 1) {
        setTimeout(finalizarProceso, 100);
      }
    });
  });

  function finalizarProceso() {
    res.send(`
      <html><head><link rel="stylesheet" href="/styles.css"></head><body>
        <div class="container">
          <h1>Importación Completada</h1>
          <p style="color: #00ff00; font-size: 18px;">Registros procesados: ${procesados}</p>
          <p style="color: ${errores > 0 ? '#ff0000' : '#00ff00'}; font-size: 18px;">Registros con error: ${errores}</p>
          <button onclick="window.location.href='/ver-inventario'">Ver Inventario</button>
          <button onclick="window.location.href='/archivos.html'">Subir Más Archivos</button>
          <button onclick="window.location.href='/'">Volver al Panel</button>
        </div>
      </body></html>
    `);
  }
});

// Descargar Excel del inventario actual
app.get('/descargar-stock-excel', requireLogin, requireRole(['ADMIN', 'DUEÑO']), (req, res) => {
  const query = `
    SELECT r.id as ropa_id, r.nombre, r.categoria, r.precio, 
           i.talla, i.stock
    FROM ropa r
    LEFT JOIN inventario_tallas i ON r.id = i.ropa_id
    ORDER BY r.id, i.talla
  `;

  connection.query(query, (err, results) => {
    if (err) {
      return res.send('Error al obtener inventario');
    }

    // Crear worksheet
    const worksheet = xlsx.utils.json_to_sheet(results);
    const workbook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(workbook, worksheet, 'Inventario');

    // Guardar archivo
    const fecha = new Date().toISOString().split('T')[0];
    const filename = `inventario_${fecha}.xlsx`;
    const filePath = path.join(__dirname, 'uploads', filename);
    
    xlsx.writeFile(workbook, filePath);
    
    // Descargar
    res.download(filePath, filename, (err) => {
      if (err) {
        res.send('Error al descargar archivo');
      }
    });
  });
});

// Descargar PDF del inventario actual
app.get('/descargar-stock-pdf', requireLogin, requireRole(['ADMIN', 'DUEÑO']), (req, res) => {
  const query = `
    SELECT r.id, r.nombre, r.categoria, r.precio, 
           i.talla, i.stock
    FROM ropa r
    LEFT JOIN inventario_tallas i ON r.id = i.ropa_id
    ORDER BY r.id, i.talla
  `;

  connection.query(query, (err, results) => {
    if (err) {
      return res.send('Error al obtener inventario');
    }

    const PDFDocument = require('pdfkit');
    const doc = new PDFDocument({ margin: 50 });

    // Configurar headers para descarga
    const fecha = new Date().toISOString().split('T')[0];
    const filename = `inventario_${fecha}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    // Pipe del PDF a la respuesta
    doc.pipe(res);

    // Título
    doc.fontSize(20).text('INVENTARIO DE ROPA', { align: 'center' });
    doc.fontSize(12).text(`Fecha: ${new Date().toLocaleDateString('es-MX')}`, { align: 'center' });
    doc.moveDown(2);

    // Tabla
    const tableTop = 150;
    const itemHeight = 25;
    let y = tableTop;

    // Headers de la tabla
    doc.fontSize(10).font('Helvetica-Bold');
    doc.text('ID', 50, y, { width: 30 });
    doc.text('Producto', 90, y, { width: 150 });
    doc.text('Categoría', 250, y, { width: 100 });
    doc.text('Precio', 360, y, { width: 60 });
    doc.text('Talla', 430, y, { width: 50 });
    doc.text('Stock', 490, y, { width: 50 });

    // Línea separadora
    y += 20;
    doc.moveTo(50, y).lineTo(550, y).stroke();
    y += 5;

    // Datos
    doc.font('Helvetica').fontSize(9);
    
    results.forEach((item, index) => {
      // Nueva página si es necesario
      if (y > 700) {
        doc.addPage();
        y = 50;
      }

      doc.text(item.id || '', 50, y, { width: 30 });
      doc.text(item.nombre || '', 90, y, { width: 150 });
      doc.text(item.categoria || '', 250, y, { width: 100 });
      doc.text(`$${item.precio || '0'}`, 360, y, { width: 60 });
      doc.text(item.talla || 'N/A', 430, y, { width: 50 });
      doc.text(item.stock || '0', 490, y, { width: 50 });

      y += itemHeight;
    });

    // Totales
    doc.moveDown(2);
    doc.font('Helvetica-Bold').fontSize(10);
    doc.text(`Total de registros: ${results.length}`, 50, y + 20);

    // Finalizar PDF
    doc.end();
  });
});

// ============================================
// REPORTES AVANZADOS CON VISTA Y FUNCIONES DE AGREGACIÓN
// ============================================

app.get('/reportes', requireLogin, requireRole(['ADMIN', 'DUEÑO']), (req, res) => {
  // Usar la VISTA con funciones de agregación
  connection.query('SELECT * FROM reporte_inventario', (err, inventario) => {
    if (err) {
      return res.send('Error al obtener reporte');
    }

    // Subconsulta: Productos con stock mayor al promedio
    const subconsultaQuery = `
      SELECT r.nombre, SUM(i.stock) as stock_total
      FROM ropa r
      INNER JOIN inventario_tallas i ON r.id = i.ropa_id
      GROUP BY r.id, r.nombre
      HAVING SUM(i.stock) > (
        SELECT AVG(total_stock) 
        FROM (
          SELECT SUM(stock) as total_stock 
          FROM inventario_tallas 
          GROUP BY ropa_id
        ) as subquery
      )
      ORDER BY stock_total DESC
    `;

    connection.query(subconsultaQuery, (err, productosDestacados) => {
      if (err) {
        return res.send('Error al obtener productos destacados');
      }

      let html = `
        <html><head><link rel="stylesheet" href="/styles.css"></head><body>
          <nav>
            <h2>REPORTES AVANZADOS</h2>
            <a href="/">Volver al Panel</a>
          </nav>
          <div class="container">
            <h1>Reporte de Inventario</h1>
            
            <!-- REPORTE GENERAL CON VISTA -->
            <div style="border: 2px solid #00ff00; padding: 20px; margin-bottom: 30px;">
              <h2>Inventario General (usando VIEW y funciones de agregación)</h2>
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Producto</th>
                    <th>Categoría</th>
                    <th>Precio</th>
                    <th>Tallas (COUNT)</th>
                    <th>Stock Total (SUM)</th>
                    <th>Promedio Stock (AVG)</th>
                    <th>Valor Inventario</th>
                  </tr>
                </thead>
                <tbody>`;

      inventario.forEach(item => {
        html += `
                  <tr>
                    <td>${item.id}</td>
                    <td>${item.nombre}</td>
                    <td>${item.categoria}</td>
                    <td>$${item.precio}</td>
                    <td>${item.total_tallas_disponibles || 0}</td>
                    <td>${item.stock_total || 0}</td>
                    <td>${item.promedio_stock_por_talla ? parseFloat(item.promedio_stock_por_talla).toFixed(2) : '0.00'}</td>
                    <td>$${item.valor_total_inventario ? parseFloat(item.valor_total_inventario).toFixed(2) : '0.00'}</td>
                  </tr>`;
      });

      html += `
                </tbody>
              </table>
            </div>

            <!-- PRODUCTOS CON SUBCONSULTA -->
            <div style="border: 2px solid #00ff00; padding: 20px; margin-bottom: 30px;">
              <h2>Productos con Stock Mayor al Promedio (usando SUBCONSULTA)</h2>
              ${productosDestacados.length === 0 ? '<p style="color:#00ff00;">No hay productos que superen el promedio</p>' : ''}
              ${productosDestacados.length > 0 ? `
              <table>
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Stock Total</th>
                  </tr>
                </thead>
                <tbody>
                  ${productosDestacados.map(p => `
                    <tr>
                      <td>${p.nombre}</td>
                      <td>${p.stock_total}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>` : ''}
            </div>

            <button onclick="window.location.href='/'">Volver</button>
          </div>
        </body></html>`;

      res.send(html);
    });
  });
});

app.listen(port, () => {
  console.log(`Servidor corriendo en http://localhost:${port}`);
});