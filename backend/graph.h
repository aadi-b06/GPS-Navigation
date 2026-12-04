#ifndef GRAPH_H
#define GRAPH_H

#include <string>
#include <vector>
#include <unordered_map>
#include <memory>

using namespace std;

struct Node {
    int id;
    string name;
    double latitude;
    double longitude;

    Node(int id, const string& name, double lat, double lon)
        : id(id), name(name), latitude(lat), longitude(lon) {}
};

struct Edge {
    int source_id;
    int dest_id;
    double distance;
    double time;

    Edge(int src, int dest, double dist, double t)
        : source_id(src), dest_id(dest), distance(dist), time(t) {}
};

class Graph {
private:
    unordered_map<int, shared_ptr<Node>> nodes;
    unordered_map<int, vector<shared_ptr<Edge>>> adjacency_list;

public:
    void addNode(shared_ptr<Node> node);
    void addEdge(shared_ptr<Edge> edge);
    shared_ptr<Node> getNode(int id) const;
    const vector<shared_ptr<Edge>>& getEdges(int node_id) const;
    unordered_map<int, shared_ptr<Node>> getAllNodes() const;
    bool nodeExists(int id) const;

    void loadFromCSV(const string& nodes_file, const string& edges_file);
};

#endif
