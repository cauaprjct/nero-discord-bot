import http from 'http';
import prometheusExporter from './PrometheusExporter';
import logger from '../utils/logger';

/**
 * MetricsServer
 *
 * HTTP server that exposes Prometheus metrics endpoint
 */
export class MetricsServer {
  private server: http.Server | null = null;
  private port: number;

  constructor(port: number = 9090) {
    this.port = port;
  }

  /**
   * Start the metrics server
   */
  start(): void {
    this.server = http.createServer(async (req, res) => {
      if (req.url === '/metrics') {
        try {
          res.setHeader('Content-Type', 'text/plain; version=0.0.4');
          const metrics = await prometheusExporter.getMetrics();
          res.end(metrics);
        } catch (error) {
          logger.error('Failed to generate metrics', { error });
          res.statusCode = 500;
          res.end('Error generating metrics');
        }
      } else if (req.url === '/health') {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ status: 'healthy', timestamp: new Date().toISOString() }));
      } else {
        res.statusCode = 404;
        res.end('Not Found');
      }
    });

    this.server.listen(this.port, () => {
      logger.info(`Metrics server listening on port ${this.port}`);
      logger.info(`Prometheus metrics available at http://localhost:${this.port}/metrics`);
    });
  }

  /**
   * Stop the metrics server
   */
  stop(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.server) {
        resolve();
        return;
      }

      this.server.close((err) => {
        if (err) {
          logger.error('Error stopping metrics server', { error: err });
          reject(err);
        } else {
          logger.info('Metrics server stopped');
          resolve();
        }
      });
    });
  }
}

export default new MetricsServer();
