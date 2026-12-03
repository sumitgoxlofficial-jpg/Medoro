import 'package:dio/dio.dart';

class HmsApiClient {
  final Dio _dio;

  HmsApiClient({required String baseUrl, String? sessionCookie})
      : _dio = Dio(
          BaseOptions(
            baseUrl: baseUrl,
            connectTimeout: const Duration(seconds: 10),
            receiveTimeout: const Duration(seconds: 15),
            headers: sessionCookie != null ? {'Cookie': sessionCookie} : null,
          ),
        );

  Future<Map<String, dynamic>> searchPatients(String query) async {
    final res = await _dio.get('/api/hms/v1/patients', queryParameters: {'q': query});
    return Map<String, dynamic>.from(res.data as Map);
  }

  Future<Map<String, dynamic>> getIpdOverview(String hospitalId) async {
    final res = await _dio.get('/api/hms/v1/ipd', queryParameters: {'hospitalId': hospitalId});
    return Map<String, dynamic>.from(res.data as Map);
  }

  Future<Map<String, dynamic>> recordNursingVitals(Map<String, dynamic> body) async {
    final res = await _dio.post('/api/hms/v1/nursing', data: body);
    return Map<String, dynamic>.from(res.data as Map);
  }

  Future<Map<String, dynamic>> collectLabSample(Map<String, dynamic> body) async {
    final res = await _dio.post('/api/hms/v1/lis/samples', data: body);
    return Map<String, dynamic>.from(res.data as Map);
  }

  Future<Map<String, dynamic>> pushOfflineBatch(Map<String, dynamic> batchBody) async {
    final res = await _dio.post('/api/hms/v1/sync', data: {'kind': 'push', ...batchBody});
    return Map<String, dynamic>.from(res.data as Map);
  }
}
