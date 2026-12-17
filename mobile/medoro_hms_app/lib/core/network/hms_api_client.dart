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

  // Always online. Never put an identifier, transaction handle or OTP into
  // the offline sync queue, a URL or an exception returned to the view.
  Future<Map<String, dynamic>> _identity(
      String patientId, Map<String, dynamic> operation) async {
    final base = Uri.parse(_dio.options.baseUrl);
    if (base.scheme != 'https' || base.host.isEmpty ||
        base.userInfo.isNotEmpty || _dio.options.headers['Cookie'] == null) {
      throw StateError('Sign in to the secure hospital server first.');
    }
    try {
      final response = await _dio.post<Map<String, dynamic>>(
        '/api/abdm/identity',
        data: {'product': 'hospital', 'id': patientId, ...operation},
        options: Options(
          followRedirects: false,
          receiveTimeout: const Duration(seconds: 60),
        ),
      );
      if (response.statusCode == 200 && response.data != null) {
        return response.data!;
      }
    } on DioException {
      throw StateError('ABHA verification requires an online, authorized session.');
    }
    throw StateError('Could not confirm the ABHA link.');
  }

  Future<Map<String, dynamic>> abhaStatus(String patientId) =>
      _identity(patientId, {'action': 'status'});

  Future<String> requestAbhaOtp(String patientId, String number,
      {required bool consent}) async {
    if (!consent) throw StateError('Participant consent is required.');
    final result = await _identity(patientId, {
      'action': 'send',
      'method': 'mobile',
      'number': number,
      'consent': consent,
    });
    return result['challenge'] as String;
  }

  Future<bool> verifyAbhaOtp(String patientId, String challenge, String otp) async {
    final result = await _identity(patientId, {
      'action': 'verify',
      'challenge': challenge,
      'otp': otp,
    });
    return result['linked'] == true;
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
